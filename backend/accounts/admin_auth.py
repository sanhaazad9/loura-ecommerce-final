
import base64
import hashlib
import hmac
import json
import time
import secrets
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import authentication, exceptions, permissions


def _b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


# =========================
# ACCESS JWT GENERATION
# =========================

def issue_jwt(user, lifetime_seconds=60 * 60 * 8):
    header = _b64(
        json.dumps(
            {"alg": "HS256", "typ": "JWT"},
            separators=(",", ":")
        ).encode()
    )

    payload = _b64(
        json.dumps(
            {
                "sub": user.pk,
                "exp": int(time.time()) + lifetime_seconds
            },
            separators=(",", ":")
        ).encode()
    )

    signing_input = f"{header}.{payload}"

    signature = _b64(
        hmac.new(
            settings.SECRET_KEY.encode(),
            signing_input.encode(),
            hashlib.sha256
        ).digest()
    )

    return f"{signing_input}.{signature}"


def issue_admin_jwt(user):
    return issue_jwt(user)


# =========================
# REFRESH TOKEN GENERATION
# =========================

def issue_refresh_token(user):
    from .models import RefreshToken

    token_value = secrets.token_urlsafe(64)

    refresh_token = RefreshToken.objects.create(
        user=user,
        token=token_value,
        expires_at=timezone.now() + timedelta(days=7)
    )

    return refresh_token.token


# =========================
# ADMIN JWT AUTHENTICATION
# =========================

class AdminJWTAuthentication(authentication.BaseAuthentication):

    def authenticate(self, request):
        parts = authentication.get_authorization_header(
            request
        ).decode("utf-8").split()

        if not parts or parts[0].lower() != "bearer":
            return None

        if len(parts) != 2:
            raise exceptions.AuthenticationFailed(
                "Invalid authorization header"
            )

        try:
            header, payload, signature = parts[1].split(".")

            header_data = json.loads(
                base64.urlsafe_b64decode(
                    header + "=" * (-len(header) % 4)
                )
            )

            if (
                header_data.get("alg") != "HS256"
                or header_data.get("typ") != "JWT"
            ):
                raise ValueError("Unsupported token")

            signing_input = f"{header}.{payload}"

            expected = _b64(
                hmac.new(
                    settings.SECRET_KEY.encode(),
                    signing_input.encode(),
                    hashlib.sha256
                ).digest()
            )

            if not hmac.compare_digest(signature, expected):
                raise ValueError("Invalid signature")

            claims = json.loads(
                base64.urlsafe_b64decode(
                    payload + "=" * (-len(payload) % 4)
                )
            )

            if claims.get("exp", 0) < time.time():
                raise ValueError("Expired token")

            from .models import User

            user = User.objects.get(
                pk=claims["sub"],
                is_active=True,
                is_staff=True,
                role=User.Role.ADMIN
            )

        except Exception as exc:
            raise exceptions.AuthenticationFailed(
                "Invalid or expired admin token"
            ) from exc

        return user, None


# =========================
# CUSTOMER JWT AUTHENTICATION
# =========================

class CustomerJWTAuthentication(authentication.BaseAuthentication):

    def authenticate(self, request):
        parts = authentication.get_authorization_header(
            request
        ).decode("utf-8").split()

        if not parts or parts[0].lower() != "bearer":
            return None

        if len(parts) != 2:
            raise exceptions.AuthenticationFailed(
                "Invalid authorization header"
            )

        token = parts[1]

        # Support old DRF tokens for existing browser sessions
        if token.count(".") != 2:

            from rest_framework.authtoken.models import Token

            try:
                user = Token.objects.select_related(
                    "user"
                ).get(key=token).user

                if (
                    not user.is_active
                    or user.is_staff
                    or user.is_superuser
                    or user.role != user.Role.CUSTOMER
                ):
                    raise exceptions.AuthenticationFailed(
                        "Invalid customer token"
                    )

                if user.is_blocked:
                    raise exceptions.PermissionDenied(
                        "Your account has been blocked."
                    )

                return user, None

            except Token.DoesNotExist as exc:
                raise exceptions.AuthenticationFailed(
                    "Invalid customer token"
                ) from exc

        # JWT authentication
        try:
            header, payload, signature = token.split(".")

            header_data = json.loads(
                base64.urlsafe_b64decode(
                    header + "=" * (-len(header) % 4)
                )
            )

            if (
                header_data.get("alg") != "HS256"
                or header_data.get("typ") != "JWT"
            ):
                raise ValueError("Unsupported token")

            signing_input = f"{header}.{payload}"

            expected = _b64(
                hmac.new(
                    settings.SECRET_KEY.encode(),
                    signing_input.encode(),
                    hashlib.sha256
                ).digest()
            )

            if not hmac.compare_digest(signature, expected):
                raise ValueError("Invalid signature")

            claims = json.loads(
                base64.urlsafe_b64decode(
                    payload + "=" * (-len(payload) % 4)
                )
            )

            if claims.get("exp", 0) < time.time():
                raise ValueError("Expired token")

            from .models import User

            user = User.objects.get(
                pk=claims["sub"],
                is_active=True,
                is_staff=False,
                is_superuser=False,
                role=User.Role.CUSTOMER
            )

            if user.is_blocked:
                raise exceptions.PermissionDenied(
                    "Your account has been blocked."
                )

        except exceptions.PermissionDenied:
            raise

        except Exception as exc:
            raise exceptions.AuthenticationFailed(
                "Invalid or expired customer token"
            ) from exc

        return user, None

    def authenticate_header(self, request):
        return "Bearer"


# =========================
# ADMIN PERMISSION
# =========================

class IsAdminUser(permissions.BasePermission):

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_staff
            and request.user.role == request.user.Role.ADMIN
        )
