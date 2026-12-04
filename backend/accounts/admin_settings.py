from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .admin_auth import AdminJWTAuthentication, IsAdminUser


@api_view(["GET", "PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_settings(request):
    user = request.user

    if request.method == "GET":
        return Response({
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "date_joined": user.date_joined,
            "last_login": user.last_login,
        })

    username = request.data.get("username", user.username)
    email = request.data.get("email", user.email)

    if not isinstance(username, str) or not username.strip():
        return Response({"username": "Name cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)
    if len(username.strip()) > 150:
        return Response({"username": "Name must be 150 characters or fewer."}, status=status.HTTP_400_BAD_REQUEST)
    if not isinstance(email, str):
        return Response({"email": "Enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

    email = email.strip().lower()
    try:
        validate_email(email)
    except ValidationError:
        return Response({"email": "Enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

    if user.__class__.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
        return Response({"email": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

    user.username = username.strip()
    user.email = email
    user.save(update_fields=["username", "email"])

    return Response({"id": user.id, "username": user.username, "email": user.email})


@api_view(["POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_change_password(request):
    user = request.user
    current_password = request.data.get("current_password", "")
    new_password = request.data.get("new_password", "")
    confirm_password = request.data.get("confirm_password", "")

    if not user.check_password(current_password):
        return Response({"current_password": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
    if new_password != confirm_password:
        return Response({"confirm_password": "The new passwords do not match."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(new_password, user=user)
    except ValidationError as error:
        return Response({"new_password": list(error.messages)}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    user.save(update_fields=["password"])
    return Response({"message": "Password updated successfully."})
