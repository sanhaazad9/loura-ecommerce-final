from django.shortcuts import render

# Create your views here.
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated, IsAdminUser, AllowAny
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authentication import TokenAuthentication

from accounts.admin_auth import AdminJWTAuthentication, CustomerJWTAuthentication

from .models import Review
from .serializers import ReviewSerializer


# =====================================
# USER - CREATE REVIEW
# =====================================

@api_view(["POST"])
@authentication_classes([CustomerJWTAuthentication, TokenAuthentication])
@permission_classes([IsAuthenticated])
def create_review(request):

    serializer = ReviewSerializer(data=request.data)

    if serializer.is_valid():

        product = serializer.validated_data["product"]

        # Prevent duplicate review
        if Review.objects.filter(
            user=request.user,
            product=product
        ).exists():

            return Response(
                {"error": "You have already reviewed this product."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer.save(user=request.user, is_approved=True)

        return Response(
            {
                "message": "Your review is now published.",
                "review": serializer.data
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# =====================================
# USER - VIEW OWN REVIEWS
# =====================================

@api_view(["GET"])
@authentication_classes([CustomerJWTAuthentication, TokenAuthentication])
@permission_classes([IsAuthenticated])
def my_reviews(request):

    reviews = Review.objects.filter(
        user=request.user
    )

    serializer = ReviewSerializer(reviews, many=True)

    return Response(serializer.data)


# =====================================
# ADMIN - VIEW ALL REVIEWS
# =====================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_reviews(request):

    reviews = Review.objects.select_related(
        "user",
        "product"
    ).all()

    serializer = ReviewSerializer(reviews, many=True)

    return Response(serializer.data)


# =====================================
# ADMIN - APPROVE / REJECT REVIEW
# =====================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def update_review_status(request, pk):

    try:
        review = Review.objects.get(pk=pk)

    except Review.DoesNotExist:

        return Response(
            {"error": "Review not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    is_approved = request.data.get("is_approved")

    if not isinstance(is_approved, bool):

        return Response(
            {"error": "is_approved must be true or false."},
            status=status.HTTP_400_BAD_REQUEST
        )

    review.is_approved = is_approved
    review.save(update_fields=["is_approved", "updated_at"])

    return Response(
        {
            "message": "Review status updated successfully.",
            "review": ReviewSerializer(review).data
        },
        status=status.HTTP_200_OK
    )


# =====================================
# ADMIN - DELETE REVIEW
# =====================================

@api_view(["DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def delete_review(request, pk):

    try:
        review = Review.objects.get(pk=pk)

    except Review.DoesNotExist:

        return Response(
            {"error": "Review not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    review.delete()

    return Response(
        {"message": "Review deleted successfully."},
        status=status.HTTP_200_OK
    )


# =====================================
# PUBLIC - APPROVED PRODUCT REVIEWS
# =====================================

@api_view(["GET"])
@permission_classes([AllowAny])
def product_reviews(request, product_id):

    reviews = Review.objects.filter(
        product_id=product_id,
        is_approved=True
    ).select_related("user")

    serializer = ReviewSerializer(reviews, many=True)

    return Response(serializer.data)
