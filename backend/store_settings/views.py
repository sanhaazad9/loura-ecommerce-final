from django.shortcuts import render

# Create your views here.
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .models import StoreSetting
from .serializers import StoreSettingSerializer
from accounts.admin_auth import AdminJWTAuthentication, IsAdminUser


# =====================================
# ADMIN - VIEW / UPDATE STORE SETTINGS
# =====================================

@api_view(["GET", "PUT", "PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_store_settings(request):

    setting = StoreSetting.objects.first()

    # CREATE DEFAULT SETTINGS IF NOT EXISTS
    if not setting:
        setting = StoreSetting.objects.create(
            store_name="Loura"
        )

    # VIEW SETTINGS
    if request.method == "GET":

        serializer = StoreSettingSerializer(setting)

        return Response(serializer.data)

    # UPDATE SETTINGS
    serializer = StoreSettingSerializer(
        setting,
        data=request.data,
        partial=(request.method == "PATCH")
    )

    if serializer.is_valid():

        serializer.save()

        return Response(
            {
                "message": "Store settings updated successfully.",
                "settings": serializer.data
            },
            status=status.HTTP_200_OK
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================
# PUBLIC - VIEW STORE SETTINGS
# =====================================

@api_view(["GET"])
@permission_classes([AllowAny])
def public_store_settings(request):

    setting = StoreSetting.objects.first()

    if not setting:

        return Response(
            {"message": "Store settings not configured."},
            status=status.HTTP_404_NOT_FOUND
        )

    serializer = StoreSettingSerializer(setting)

    return Response(serializer.data)
