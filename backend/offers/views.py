from django.shortcuts import render

# Create your views here.
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework import status

from .models import Offer
from .serializers import OfferSerializer
from accounts.admin_auth import AdminJWTAuthentication


# ==================================
# ADMIN - LIST & CREATE OFFERS
# ==================================

@api_view(["GET", "POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_offers(request):

    if request.method == "GET":

        offers = Offer.objects.all()

        serializer = OfferSerializer(
            offers,
            many=True
        )

        return Response(serializer.data)

    serializer = OfferSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save()

        return Response(
            {
                "message": "Offer created successfully",
                "offer": serializer.data
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# ==================================
# ADMIN - OFFER DETAIL, UPDATE, DELETE
# ==================================

@api_view(["GET", "PUT", "PATCH", "DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_offer_detail(request, pk):

    offer = get_object_or_404(
        Offer,
        pk=pk
    )

    if request.method == "GET":

        serializer = OfferSerializer(offer)

        return Response(serializer.data)

    if request.method in ["PUT", "PATCH"]:

        serializer = OfferSerializer(
            offer,
            data=request.data,
            partial=request.method == "PATCH"
        )

        if serializer.is_valid():
            serializer.save()

            return Response(
                {
                    "message": "Offer updated successfully",
                    "offer": serializer.data
                }
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    offer.delete()

    return Response(
        {"message": "Offer deleted successfully"},
        status=status.HTTP_200_OK
    )


# ==================================
# ADMIN - ACTIVATE / DEACTIVATE
# ==================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def toggle_offer_status(request, pk):

    offer = get_object_or_404(
        Offer,
        pk=pk
    )

    offer.is_active = not offer.is_active

    offer.save(update_fields=["is_active", "updated_at"])

    return Response({
        "message": (
            "Offer activated successfully"
            if offer.is_active
            else "Offer deactivated successfully"
        ),
        "is_active": offer.is_active
    })


# ==================================
# CUSTOMER - ACTIVE OFFERS
# ==================================

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def active_offers(request):

    offers = Offer.objects.filter(
        is_active=True
    ).select_related(
        "product",
        "category"
    )

    serializer = OfferSerializer(
        offers,
        many=True
    )

    return Response(serializer.data)
