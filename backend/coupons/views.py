
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Q
from django.utils import timezone

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework import status
from rest_framework.authentication import TokenAuthentication

from .models import Coupon, CouponUsage
from .serializers import CouponSerializer

from accounts.admin_auth import (
    AdminJWTAuthentication,
    CustomerJWTAuthentication,
)

from products.models import Cart, CartItem, Product
from offers.models import Offer


# ==================================
# COUPON DISCOUNT CALCULATION
# ==================================

def calculate_coupon_discount(coupon, subtotal):
    subtotal = Decimal(str(subtotal))

    if subtotal <= 0:
        return Decimal("0.00")

    if subtotal < coupon.minimum_order_amount:
        return Decimal("0.00")

    if coupon.discount_type == "percentage":
        discount = (
            subtotal * coupon.discount_value / Decimal("100")
        )

        if coupon.maximum_discount is not None:
            discount = min(
                discount,
                coupon.maximum_discount
            )
    else:
        discount = coupon.discount_value

    # Minimum ₹1 product amount must remain payable.
    maximum_discount = max(
        Decimal("0.00"),
        subtotal - Decimal("1.00")
    )

    discount = min(
        discount,
        maximum_discount
    )

    return discount.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


# ==================================
# GET PRODUCT PRICE WITH DISCOUNTS
# ==================================

def get_product_discounted_price(product):

    original_price = Decimal(str(product.price))

    discount_percentage = Decimal(
        str(product.discount_percentage or 0)
    )

    product_price = (
        original_price
        * (Decimal("100") - discount_percentage)
        / Decimal("100")
    )

    best_offer_price = original_price

    now = timezone.now()

    offers = Offer.objects.filter(
        is_active=True,
        start_date__lte=now,
        expiry_date__gte=now,
    ).filter(
        Q(product=product) |
        Q(category=product.category)
    )

    for offer in offers:

        if offer.discount_type == "percentage":

            offer_discount = (
                original_price
                * offer.discount_value
                / Decimal("100")
            )

            if offer.maximum_discount is not None:
                offer_discount = min(
                    offer_discount,
                    offer.maximum_discount
                )

        else:
            offer_discount = offer.discount_value

        offer_price = (
            original_price
            - min(offer_discount, original_price)
        )

        best_offer_price = min(
            best_offer_price,
            offer_price
        )

    return min(
        product_price,
        best_offer_price
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


# ==================================
# GET CART SUBTOTAL
# ==================================

def get_cart_subtotal(user, product_id=None, quantity=1):

    # Direct product purchase
    if product_id:

        try:
            quantity = int(quantity)

            product = Product.objects.select_related(
                "category"
            ).get(
                pk=product_id,
                is_deleted=False,
                is_published=True,
            )

        except (
            Product.DoesNotExist,
            TypeError,
            ValueError,
        ):
            return Decimal("0.00"), None

        if quantity < 1 or quantity > 10:
            return Decimal("0.00"), None

        unit_price = get_product_discounted_price(
            product
        )

        subtotal = (
            unit_price * quantity
        ).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

        return subtotal, None

    # Cart purchase
    cart, _ = Cart.objects.get_or_create(
        user=user
    )

    cart_items = CartItem.objects.select_related(
        "product",
        "product__category"
    ).filter(
        cart=cart
    )

    subtotal = Decimal("0.00")

    for item in cart_items:

        product = item.product

        if (
            product.is_deleted
            or not product.is_published
        ):
            continue

        unit_price = get_product_discounted_price(
            product
        )

        subtotal += (
            unit_price * item.quantity
        )

    return subtotal.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    ), cart


# ==================================
# CHECK COUPON USAGE
# ==================================

def check_coupon_usage(coupon, user):

    if coupon.usage_limit is not None:

        if coupon.used_count >= coupon.usage_limit:
            return False, "Coupon usage limit reached."

    user_usage = CouponUsage.objects.filter(
        coupon=coupon,
        user=user
    ).count()

    if user_usage >= coupon.per_user_limit:
        return False, "You have already used this coupon."

    return True, None


# ==================================
# ADMIN - COUPON CRUD
# ==================================

@api_view(["GET", "POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_coupons(request):

    if request.method == "GET":

        coupons = Coupon.objects.all()

        search = request.query_params.get("search")

        if search:
            coupons = coupons.filter(
                code__icontains=search
            )

        serializer = CouponSerializer(
            coupons,
            many=True
        )

        return Response(serializer.data)

    serializer = CouponSerializer(
        data=request.data
    )

    if serializer.is_valid():

        coupon = serializer.save(
            code=serializer.validated_data["code"].upper()
        )

        return Response(
            CouponSerializer(coupon).data,
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


@api_view(["GET", "PUT", "PATCH", "DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_coupon_detail(request, pk):

    coupon = Coupon.objects.filter(
        pk=pk
    ).first()

    if not coupon:
        return Response(
            {"message": "Coupon not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    if request.method == "GET":
        return Response(
            CouponSerializer(coupon).data
        )

    if request.method in ["PUT", "PATCH"]:

        serializer = CouponSerializer(
            coupon,
            data=request.data,
            partial=request.method == "PATCH"
        )

        if serializer.is_valid():

            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    coupon.delete()

    return Response({
        "message": "Coupon deleted successfully"
    })


@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def toggle_coupon_status(request, pk):

    coupon = Coupon.objects.filter(
        pk=pk
    ).first()

    if not coupon:
        return Response(
            {"message": "Coupon not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    coupon.is_active = not coupon.is_active

    coupon.save(
        update_fields=["is_active", "updated_at"]
    )

    return Response({
        "message": "Coupon status updated",
        "is_active": coupon.is_active
    })


# ==================================
# USER - AVAILABLE COUPONS
# ==================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication,
])
@permission_classes([IsAuthenticated])
def available_coupons(request):

    coupons = Coupon.objects.filter(
        is_active=True,
        start_date__lte=timezone.now(),
        expiry_date__gte=timezone.now()
    )

    coupons = [
        coupon
        for coupon in coupons
        if (
            coupon.usage_limit is None
            or coupon.used_count < coupon.usage_limit
        )
        and CouponUsage.objects.filter(
            coupon=coupon,
            user=request.user
        ).count() < coupon.per_user_limit
    ]

    return Response(
        CouponSerializer(
            coupons,
            many=True
        ).data
    )


# ==================================
# USER - VALIDATE COUPON
# ==================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication,
])
@permission_classes([IsAuthenticated])
def validate_coupon(request):

    code = request.data.get(
        "code", ""
    ).strip().upper()

    if not code:
        return Response(
            {"message": "Coupon code is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    coupon = Coupon.objects.filter(
        code=code
    ).first()

    if not coupon:
        return Response(
            {"message": "Invalid coupon code"},
            status=status.HTTP_404_NOT_FOUND
        )

    if not coupon.is_valid:
        return Response(
            {"message": "Coupon is expired or inactive"},
            status=status.HTTP_400_BAD_REQUEST
        )

    usage_valid, usage_message = check_coupon_usage(
        coupon,
        request.user
    )

    if not usage_valid:
        return Response(
            {"message": usage_message},
            status=status.HTTP_400_BAD_REQUEST
        )

    subtotal, _ = get_cart_subtotal(
        request.user,
        product_id=request.data.get("product_id"),
        quantity=request.data.get("quantity", 1),
    )

    if subtotal <= 0:
        return Response(
            {
                "message": "This product is unavailable for purchase."
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    if subtotal < coupon.minimum_order_amount:
        return Response(
            {
                "message": "Minimum order amount not reached",
                "minimum_order_amount": coupon.minimum_order_amount,
                "cart_subtotal": subtotal
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    discount = calculate_coupon_discount(
        coupon,
        subtotal
    )

    return Response({
        "message": "Coupon applied successfully",
        "coupon": CouponSerializer(coupon).data,
        "subtotal": subtotal,
        "discount": discount,
        "total_after_discount": subtotal - discount
    })


# ==================================
# USER - APPLY COUPON
# ==================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication,
])
@permission_classes([IsAuthenticated])
def apply_coupon(request):

    code = request.data.get(
        "code", ""
    ).strip().upper()

    if not code:
        return Response(
            {"message": "Coupon code is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    coupon = Coupon.objects.filter(
        code=code
    ).first()

    if not coupon or not coupon.is_valid:
        return Response(
            {"message": "Invalid or expired coupon"},
            status=status.HTTP_400_BAD_REQUEST
        )

    usage_valid, usage_message = check_coupon_usage(
        coupon,
        request.user
    )

    if not usage_valid:
        return Response(
            {"message": usage_message},
            status=status.HTTP_400_BAD_REQUEST
        )

    subtotal, _ = get_cart_subtotal(
        request.user
    )

    if subtotal <= 0:
        return Response(
            {"message": "Your cart is empty or unavailable."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if subtotal < coupon.minimum_order_amount:
        return Response(
            {"message": "Minimum order amount not reached"},
            status=status.HTTP_400_BAD_REQUEST
        )

    discount = calculate_coupon_discount(
        coupon,
        subtotal
    )

    return Response({
        "message": "Coupon applied",
        "coupon_code": coupon.code,
        "discount": discount,
        "subtotal": subtotal,
        "total_after_discount": subtotal - discount
    })


# ==================================
# USER - REMOVE COUPON
# ==================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication,
])
@permission_classes([IsAuthenticated])
def remove_coupon(request):

    return Response({
        "message": "Coupon removed",
        "discount": Decimal("0.00")
    })
