from django.shortcuts import render
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.crypto import get_random_string
from django.conf import settings

from datetime import timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

import time
import json

from rest_framework.decorators import (
    api_view,
    throttle_classes,
    authentication_classes,
    permission_classes,
)
from rest_framework.throttling import AnonRateThrottle
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from rest_framework.authtoken.models import Token

from django.contrib.auth.hashers import check_password, make_password

from .models import (
    Otp,
    User,
    Address,
    PendingRegistration,
    RefreshToken,
)

from .serializers import (
    OtpRegisterSerializer,
    VerifyOTPSerializer,
    RegisterSerializer,
    LoginSerializer,
    ForgotPasswordSerializer,
    VerifyForgotPasswordOTPSerializer,
    ResetPasswordSerializer,
    ProfileSerializer,
    AddressSerializer,
    ChangePasswordSerializer,
    EmailChangeSerializer,
)

from .utils import generate_otp, send_otp_email

from .admin_auth import (
    AdminJWTAuthentication,
    CustomerJWTAuthentication,
    IsAdminUser,
    issue_admin_jwt,
    issue_jwt,
    issue_refresh_token,
)


# =====================================================
# OTP LIMIT
# =====================================================

def otp_issue_limited(email, purpose):
    now = timezone.now()

    recent_count = Otp.objects.filter(
        email=email,
        purpose=purpose,
        created_at__gte=now - timedelta(minutes=10)
    ).count()

    latest = Otp.objects.filter(
        email=email,
        purpose=purpose
    ).first()

    return (
        recent_count >= 5
        or bool(
            latest
            and latest.created_at > now - timedelta(seconds=60)
        )
    )


# =====================================================
# THROTTLES
# =====================================================

class LoginRateThrottle(AnonRateThrottle):
    rate = "5/minute"


class RegistrationRateThrottle(AnonRateThrottle):
    rate = "5/hour"


class OtpRateThrottle(AnonRateThrottle):
    rate = "10/minute"


class ForgotPasswordRateThrottle(AnonRateThrottle):
    rate = "3/hour"


class ResetPasswordRateThrottle(AnonRateThrottle):
    rate = "5/hour"


# =====================================================
# TOKEN HELPERS
# =====================================================

def revoke_user_refresh_tokens(user):
    RefreshToken.objects.filter(
        user=user,
        is_revoked=False
    ).update(is_revoked=True)


def customer_token_response(user, message):
    access_token = issue_jwt(user, 60 * 15)
    refresh_token = issue_refresh_token(user)

    return {
        "message": message,
        "token": access_token,
        "access": access_token,
        "refresh": refresh_token,
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
        }
    }


# =====================================================
# CUSTOMER LOGIN
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def login(request):

    serializer = LoginSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]
        password = serializer.validated_data["password"]

        user = User.objects.filter(email=email).first()

        if not user:
            return Response(
                {"error": "Invalid email or password"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not user.check_password(password):
            return Response(
                {"error": "Invalid email or password"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if user.is_blocked:
            return Response(
                {"error": "Your account has been blocked"},
                status=status.HTTP_403_FORBIDDEN
            )

        if not user.is_active:
            return Response(
                {"error": "Your account is inactive"},
                status=status.HTTP_403_FORBIDDEN
            )

        if user.role != User.Role.CUSTOMER:
            return Response(
                {"error": "Use the admin sign-in page for this account."},
                status=status.HTTP_403_FORBIDDEN
            )

        token, created = Token.objects.get_or_create(user=user)

        response_data = customer_token_response(
            user,
            "Login successful"
        )

        response_data["legacy_token"] = token.key

        return Response(
            response_data,
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# GOOGLE LOGIN
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def google_login(request):

    credential = request.data.get("credential", "")

    if not credential:
        return Response(
            {"error": "Google credential is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not settings.GOOGLE_CLIENT_ID:
        return Response(
            {
                "error": (
                    "Google sign-in is not configured yet. "
                    "Set GOOGLE_CLIENT_ID on the backend."
                )
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    try:
        query = urlencode({"id_token": credential})

        with urlopen(
            f"https://oauth2.googleapis.com/tokeninfo?{query}",
            timeout=5
        ) as response:
            claims = json.loads(response.read())

    except HTTPError as exc:

        if exc.code in (400, 401):
            return Response(
                {"error": "Google sign-in could not verify your account."},
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response(
            {"error": "Google sign-in is temporarily unavailable."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    except (URLError, TimeoutError, json.JSONDecodeError):

        return Response(
            {"error": "Google sign-in is temporarily unavailable."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    valid_issuer = claims.get("iss") in (
        "accounts.google.com",
        "https://accounts.google.com"
    )

    try:
        token_is_live = int(claims.get("exp", 0)) > time.time()
    except (TypeError, ValueError):
        token_is_live = False

    if (
        claims.get("aud") != settings.GOOGLE_CLIENT_ID
        or not valid_issuer
        or not token_is_live
        or claims.get("email_verified") not in (True, "true")
        or not claims.get("sub")
    ):
        return Response(
            {"error": "Google account verification failed."},
            status=status.HTTP_400_BAD_REQUEST
        )

    email = (claims.get("email") or "").strip().lower()

    if not email:
        return Response(
            {"error": "Google did not provide an email address."},
            status=status.HTTP_400_BAD_REQUEST
        )

    user = User.objects.filter(email__iexact=email).first()

    if user is None:

        base_name = (
            claims.get("name") or email.split("@")[0]
        ).strip()[:150]

        username = base_name

        while User.objects.filter(username__iexact=username).exists():
            suffix = get_random_string(5)
            username = f"{base_name[:144]}-{suffix}"

        user = User.objects.create_user(
            username=username,
            email=email,
            first_name=(claims.get("given_name") or "")[:150],
            last_name=(claims.get("family_name") or "")[:150],
            password=None,
        )

    if (
        user.is_blocked
        or not user.is_active
        or user.role != User.Role.CUSTOMER
        or user.is_staff
        or user.is_superuser
    ):
        return Response(
            {"error": "This account cannot sign in as a customer."},
            status=status.HTTP_403_FORBIDDEN
        )

    return Response(
        customer_token_response(
            user,
            "Google sign-in successful."
        ),
        status=status.HTTP_200_OK
    )


# =====================================================
# REFRESH ACCESS TOKEN
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def refresh_access_token(request):

    refresh_value = request.data.get("refresh")

    if not refresh_value:
        return Response(
            {"error": "Refresh token is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    with transaction.atomic():

        refresh_record = RefreshToken.objects.select_for_update().filter(
            token=refresh_value
        ).first()

        if not refresh_record:
            return Response(
                {"error": "Invalid refresh token."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if refresh_record.is_revoked:
            return Response(
                {"error": "Refresh token has already been used or revoked."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if (
            refresh_record.expires_at
            and timezone.now() >= refresh_record.expires_at
        ):
            refresh_record.is_revoked = True
            refresh_record.save(update_fields=["is_revoked"])

            return Response(
                {"error": "Refresh token has expired. Please sign in again."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        user = refresh_record.user

        if (
            not user.is_active
            or user.is_blocked
            or user.is_staff
            or user.is_superuser
            or user.role != User.Role.CUSTOMER
        ):
            refresh_record.is_revoked = True
            refresh_record.save(update_fields=["is_revoked"])

            return Response(
                {"error": "This account cannot refresh its session."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Revoke the old refresh token.
        refresh_record.is_revoked = True
        refresh_record.save(update_fields=["is_revoked"])

        # Generate a new access token.
        access_token = issue_jwt(user, 60 * 15)

        # Generate a new refresh token.
        new_refresh_token = issue_refresh_token(user)

    return Response(
        {
            "access": access_token,
            "token": access_token,
            "refresh": new_refresh_token,
            "message": "Token refreshed successfully."
        },
        status=status.HTTP_200_OK
    )


# =====================================================
# CUSTOMER LOGOUT
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
def customer_logout(request):

    refresh_value = request.data.get("refresh")

    if not refresh_value:
        return Response(
            {"error": "Refresh token is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    updated = RefreshToken.objects.filter(
        token=refresh_value,
        is_revoked=False
    ).update(is_revoked=True)

    if not updated:
        return Response(
            {"message": "Session already expired or revoked."},
            status=status.HTTP_200_OK
        )

    return Response(
        {"message": "Logged out successfully."},
        status=status.HTTP_200_OK
    )


# =====================================================
# NORMAL REGISTRATION
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RegistrationRateThrottle])
def register(request):

    serializer = RegisterSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save()

        return Response(
            {"message": "Registration successful"},
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# REGISTER WITH OTP
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([RegistrationRateThrottle])
def register_with_otp(request):

    serializer = OtpRegisterSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]

        if otp_issue_limited(email, "EMAIL_VERIFICATION"):
            return Response(
                {"error": "Please wait before requesting another code."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        pending, created = PendingRegistration.objects.update_or_create(
            email=email,
            defaults={
                "username": serializer.validated_data["username"],
                "password_hash": make_password(
                    serializer.validated_data["password"]
                ),
                "phone": serializer.validated_data.get("phone", ""),
            }
        )

        Otp.objects.filter(
            email=email,
            purpose="EMAIL_VERIFICATION",
            is_verified=False
        ).update(expires_at=timezone.now())

        otp = generate_otp(email, "EMAIL_VERIFICATION")

        send_otp_email(email, otp, "EMAIL_VERIFICATION")

        return Response(
            {
                "message": (
                    "OTP sent successfully. Please verify your email."
                )
            },
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# VERIFY REGISTRATION OTP
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([OtpRateThrottle])
def verify_registration_otp(request):

    serializer = VerifyOTPSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]
        otp = serializer.validated_data["otp"]

        otp_record = Otp.objects.filter(
            email=email,
            purpose="EMAIL_VERIFICATION",
            is_verified=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "OTP not found"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if otp_record.attempts >= 5:
            return Response(
                {
                    "error": (
                        "Too many incorrect attempts. Request a new code."
                    )
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        if timezone.now() > otp_record.expires_at:
            return Response(
                {"error": "OTP expired"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not check_password(otp, otp_record.otp_hash):

            otp_record.attempts += 1
            otp_record.save(update_fields=["attempts"])

            return Response(
                {"error": "Invalid OTP"},
                status=status.HTTP_400_BAD_REQUEST
            )

        pending = PendingRegistration.objects.filter(
            email=email
        ).first()

        if not pending:
            return Response(
                {"error": "Registration details not found"},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = User(
            username=pending.username,
            email=pending.email,
            phone=pending.phone
        )

        user.password = pending.password_hash
        user.save()

        otp_record.is_verified = True
        otp_record.save()

        pending.delete()

        return Response(
            {"message": "Registration completed successfully"},
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# RESEND REGISTRATION OTP
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([OtpRateThrottle])
def resend_otp(request):

    email = request.data.get("email")

    if not email:
        return Response(
            {"error": "Email is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    pending = PendingRegistration.objects.filter(
        email=email
    ).first()

    if not pending:
        return Response(
            {"error": "Pending registration not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    if otp_issue_limited(email, "EMAIL_VERIFICATION"):
        return Response(
            {"error": "Please wait before requesting another code."},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )

    Otp.objects.filter(
        email=email,
        purpose="EMAIL_VERIFICATION",
        is_verified=False
    ).update(expires_at=timezone.now())

    otp = generate_otp(email, "EMAIL_VERIFICATION")

    send_otp_email(email, otp, "EMAIL_VERIFICATION")

    return Response(
        {"message": "New OTP sent successfully"},
        status=status.HTTP_200_OK
    )


# =====================================================
# FORGOT PASSWORD
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([ForgotPasswordRateThrottle])
def forgot_password(request):

    serializer = ForgotPasswordSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]

        user = User.objects.filter(email=email).first()

        if not user:
            return Response(
                {"error": "User with this email does not exist"},
                status=status.HTTP_404_NOT_FOUND
            )

        if otp_issue_limited(email, "PASSWORD_RESET"):
            return Response(
                {"error": "Please wait before requesting another code."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        Otp.objects.filter(
            email=email,
            purpose="PASSWORD_RESET",
            is_verified=False
        ).update(expires_at=timezone.now())

        otp = generate_otp(email, "PASSWORD_RESET")

        send_otp_email(email, otp, "PASSWORD_RESET")

        return Response(
            {"message": "Password reset OTP sent successfully"},
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# VERIFY FORGOT PASSWORD OTP
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([OtpRateThrottle])
def verify_forgot_password_otp(request):

    serializer = VerifyForgotPasswordOTPSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]
        otp = serializer.validated_data["otp"]

        otp_record = Otp.objects.filter(
            email=email,
            purpose="PASSWORD_RESET",
            is_verified=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "OTP not found"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if otp_record.attempts >= 5:
            return Response(
                {
                    "error": (
                        "Too many incorrect attempts. Request a new code."
                    )
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        if timezone.now() > otp_record.expires_at:
            return Response(
                {"error": "OTP expired"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not check_password(otp, otp_record.otp_hash):

            otp_record.attempts += 1
            otp_record.save()

            return Response(
                {"error": "Invalid OTP"},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp_record.is_verified = True
        otp_record.save()

        return Response(
            {"message": "OTP verified successfully"},
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# RESET PASSWORD
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([ResetPasswordRateThrottle])
def reset_password(request):

    serializer = ResetPasswordSerializer(data=request.data)

    if serializer.is_valid():

        email = serializer.validated_data["email"]
        new_password = serializer.validated_data["new_password"]

        user = User.objects.filter(email=email).first()

        if not user:
            return Response(
                {"error": "User not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        otp_record = Otp.objects.filter(
            email=email,
            purpose="PASSWORD_RESET",
            is_verified=True
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "Please verify OTP first"},
                status=status.HTTP_400_BAD_REQUEST
            )

        if timezone.now() > otp_record.expires_at:
            otp_record.delete()

            return Response(
                {
                    "error": (
                        "OTP expired. Request a new password reset code."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()

        # Revoke all existing sessions after password reset.
        revoke_user_refresh_tokens(user)
        Token.objects.filter(user=user).delete()

        otp_record.delete()

        return Response(
            {"message": "Password reset successful"},
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# USER PROFILE
# =====================================================

@api_view(["GET", "PATCH"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def user_profile(request):

    if request.user.is_blocked:
        return Response(
            {"error": "Your account has been blocked"},
            status=status.HTTP_403_FORBIDDEN
        )

    if request.method == "GET":

        serializer = ProfileSerializer(request.user)

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )

    serializer = ProfileSerializer(
        request.user,
        data=request.data,
        partial=True
    )

    if serializer.is_valid():

        serializer.save()

        return Response(
            {
                "message": "Profile updated successfully",
                "user": serializer.data
            },
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================================
# RESEND FORGOT PASSWORD OTP
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([OtpRateThrottle])
def resend_forgot_password_otp(request):

    email = request.data.get("email")

    if not email:
        return Response(
            {"error": "Email is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    user = User.objects.filter(email=email).first()

    if not user:
        return Response(
            {"error": "User not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    if otp_issue_limited(email, "PASSWORD_RESET"):
        return Response(
            {"error": "Please wait before requesting another code."},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )

    Otp.objects.filter(
        email=email,
        purpose="PASSWORD_RESET",
        is_verified=False
    ).update(expires_at=timezone.now())

    otp = generate_otp(email, "PASSWORD_RESET")

    send_otp_email(email, otp, "PASSWORD_RESET")

    return Response(
        {"message": "New password reset OTP sent successfully"},
        status=status.HTTP_200_OK
    )


# =====================================================
# ADMIN LOGIN
# =====================================================

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def admin_login(request):

    email = (request.data.get("email") or "").strip().lower()
    password = request.data.get("password") or ""

    user = User.objects.filter(
        email__iexact=email,
        role=User.Role.ADMIN,
        is_staff=True,
        is_active=True,
    ).first()

    if not user or not user.check_password(password):
        return Response(
            {"error": "Invalid email or password."},
            status=status.HTTP_400_BAD_REQUEST
        )

    return Response(
        {
            "token": issue_admin_jwt(user),
            "user": {
                "name": user.get_full_name() or user.username,
                "email": user.email
            }
        }
    )


# =====================================================
# ADMIN CUSTOMER PAGINATION
# =====================================================

class AdminCustomerPagination(PageNumberPagination):

    page_size = 8
    page_size_query_param = "page_size"
    max_page_size = 50


# =====================================================
# ADMIN CUSTOMERS
# =====================================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_customers(request):

    customers = User.objects.filter(
        role=User.Role.CUSTOMER,
        is_staff=False,
        is_superuser=False
    )

    queryset = customers.order_by("-date_joined")

    status_filter = request.query_params.get("status", "all")

    if status_filter == "active":
        queryset = queryset.filter(is_blocked=False)

    elif status_filter == "blocked":
        queryset = queryset.filter(is_blocked=True)

    query = request.query_params.get("search", "").strip()

    if query:
        queryset = queryset.filter(
            Q(first_name__icontains=query)
            | Q(last_name__icontains=query)
            | Q(username__icontains=query)
            | Q(email__icontains=query)
            | Q(phone__icontains=query)
        )

    paginator = AdminCustomerPagination()

    page = paginator.paginate_queryset(queryset, request)

    rows = [
        {
            "id": u.pk,
            "name": u.get_full_name() or u.username,
            "email": u.email,
            "mobile": u.phone,
            "orders": 0,
            "status": "Blocked" if u.is_blocked else "Active",
            "created_at": u.date_joined
        }
        for u in page
    ]

    counts = {
        "all": customers.count(),
        "active": customers.filter(is_blocked=False).count(),
        "blocked": customers.filter(is_blocked=True).count(),
    }

    return paginator.get_paginated_response(
        {
            "results": rows,
            "counts": counts
        }
    )


# =====================================================
# ADMIN BLOCK / UNBLOCK CUSTOMER
# =====================================================

@api_view(["POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_customer_block(request, user_id):

    user = User.objects.filter(
        pk=user_id,
        role=User.Role.CUSTOMER,
        is_staff=False,
        is_superuser=False,
    ).first()

    if not user:
        return Response(
            {"error": "Customer not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    blocked = request.data.get("blocked")

    if not isinstance(blocked, bool):
        return Response(
            {"error": "blocked must be true or false."},
            status=status.HTTP_400_BAD_REQUEST
        )

    user.is_blocked = blocked
    user.save(update_fields=["is_blocked"])

    if blocked:

        Token.objects.filter(user=user).delete()

        revoke_user_refresh_tokens(user)

    return Response(
        {
            "id": user.pk,
            "blocked": blocked,
            "status": "Blocked" if blocked else "Active"
        }
    )


# =====================================================
# CUSTOMER ACCESS CHECK
# =====================================================

def customer_access(request):

    if request.user.is_blocked:
        return Response(
            {"error": "Your account has been blocked."},
            status=status.HTTP_403_FORBIDDEN
        )

    return None


# =====================================================
# CUSTOMER ADDRESSES
# =====================================================

@api_view(["GET", "POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def customer_addresses(request):

    denied = customer_access(request)

    if denied:
        return denied

    if request.method == "GET":

        return Response(
            AddressSerializer(
                Address.objects.filter(user=request.user),
                many=True
            ).data
        )

    serializer = AddressSerializer(data=request.data)

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    address = serializer.save(user=request.user)

    if address.is_default:

        Address.objects.filter(
            user=request.user
        ).exclude(
            pk=address.pk
        ).update(is_default=False)

    elif not Address.objects.filter(
        user=request.user,
        is_default=True
    ).exists():

        address.is_default = True
        address.save(update_fields=["is_default"])

    return Response(
        AddressSerializer(address).data,
        status=status.HTTP_201_CREATED
    )


# =====================================================
# CUSTOMER ADDRESS DETAIL
# =====================================================

@api_view(["PATCH", "DELETE"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def customer_address_detail(request, address_id):

    denied = customer_access(request)

    if denied:
        return denied

    address = Address.objects.filter(
        pk=address_id,
        user=request.user
    ).first()

    if not address:
        return Response(
            {"error": "Address not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    if request.method == "DELETE":

        was_default = address.is_default

        address.delete()

        if was_default:

            replacement = Address.objects.filter(
                user=request.user
            ).first()

            if replacement:
                replacement.is_default = True
                replacement.save(update_fields=["is_default"])

        return Response(status=status.HTTP_204_NO_CONTENT)

    serializer = AddressSerializer(
        address,
        data=request.data,
        partial=True
    )

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    address = serializer.save()

    if address.is_default:

        Address.objects.filter(
            user=request.user
        ).exclude(
            pk=address.pk
        ).update(is_default=False)

    return Response(AddressSerializer(address).data)


# =====================================================
# CHANGE PASSWORD
# =====================================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def change_password(request):

    denied = customer_access(request)

    if denied:
        return denied

    serializer = ChangePasswordSerializer(
        data=request.data,
        context={"request": request}
    )

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    if not request.user.check_password(
        serializer.validated_data["current_password"]
    ):
        return Response(
            {"current_password": ["Current password is incorrect."]},
            status=status.HTTP_400_BAD_REQUEST
        )

    request.user.set_password(
        serializer.validated_data["new_password"]
    )

    request.user.save(update_fields=["password"])

    Token.objects.filter(user=request.user).delete()

    revoke_user_refresh_tokens(request.user)

    return Response(
        {"message": "Password changed. Please sign in again."}
    )


# =====================================================
# REQUEST EMAIL CHANGE
# =====================================================

@api_view(["POST"])
@throttle_classes([OtpRateThrottle])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def request_email_change(request):

    denied = customer_access(request)

    if denied:
        return denied

    serializer = EmailChangeSerializer(data=request.data)

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    email = serializer.validated_data["email"].strip().lower()

    if email == request.user.email.lower():
        return Response(
            {"error": "This is already your email address."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if (
        User.objects.filter(email__iexact=email).exists()
        or PendingRegistration.objects.filter(email__iexact=email).exists()
    ):
        return Response(
            {"error": "This email address is already in use."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if otp_issue_limited(email, "EMAIL_CHANGE"):
        return Response(
            {"error": "Please wait before requesting another code."},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )

    Otp.objects.filter(
        email=email,
        purpose="EMAIL_CHANGE",
        is_verified=False
    ).update(expires_at=timezone.now())

    otp = generate_otp(email, "EMAIL_CHANGE")

    send_otp_email(email, otp, "EMAIL_CHANGE")

    return Response(
        {
            "message": (
                "Verification code sent to your new email address."
            )
        }
    )


# =====================================================
# VERIFY EMAIL CHANGE
# =====================================================

@api_view(["POST"])
@throttle_classes([OtpRateThrottle])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def verify_email_change(request):

    denied = customer_access(request)

    if denied:
        return denied

    serializer = VerifyOTPSerializer(data=request.data)

    if not serializer.is_valid():
        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    email = serializer.validated_data["email"].strip().lower()

    otp_record = Otp.objects.filter(
        email=email,
        purpose="EMAIL_CHANGE",
        is_verified=False
    ).first()

    if not otp_record:
        return Response(
            {
                "error": (
                    "Verification code not found. Request a new code."
                )
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    if otp_record.attempts >= 5:
        return Response(
            {"error": "Too many incorrect attempts. Request a new code."},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )

    if timezone.now() > otp_record.expires_at:
        return Response(
            {"error": "Verification code expired."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not check_password(
        serializer.validated_data["otp"],
        otp_record.otp_hash
    ):

        otp_record.attempts += 1
        otp_record.save(update_fields=["attempts"])

        return Response(
            {"error": "Invalid verification code."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if User.objects.filter(
        email__iexact=email
    ).exclude(
        pk=request.user.pk
    ).exists():

        return Response(
            {"error": "This email address is already in use."},
            status=status.HTTP_400_BAD_REQUEST
        )

    request.user.email = email
    request.user.save(update_fields=["email"])

    otp_record.delete()

    return Response(
        {
            "message": "Email address updated successfully.",
            "email": request.user.email
        }
    )