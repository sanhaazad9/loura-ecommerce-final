
import json
import hmac
import hashlib
from types import SimpleNamespace
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from io import BytesIO

import razorpay

from django.conf import settings
from django.db import transaction, models
from django.db.models import Q, F, Count, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from rest_framework.decorators import (
    api_view,
    permission_classes,
    authentication_classes,
)
from rest_framework.permissions import (
    IsAuthenticated,
    IsAdminUser,
    AllowAny,
)
from rest_framework.response import Response
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.exceptions import ValidationError
from rest_framework.authentication import TokenAuthentication

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from accounts.admin_auth import (
    AdminJWTAuthentication,
    CustomerJWTAuthentication,
)

from accounts.models import Address
from store_settings.models import StoreSetting
from products.models import Cart, CartItem, Product
from coupons.models import Coupon, CouponUsage
from offers.models import Offer

from .models import (
    Order,
    OrderItem,
    ReturnRequest,
    CancellationRequest,
    Refund,
    WalletTransaction,
    CheckoutAttempt,
    RazorpayWebhookEvent,
)

from .serializers import (
    CheckoutItemSerializer,
    CheckoutSummarySerializer,
    OrderSerializer,
    ReturnRequestSerializer,
    CancellationRequestSerializer,
    RefundSerializer,
)


# ==========================================
# COMMON HELPERS
# ==========================================

def get_discounted_price(product):

    original_price = product.price

    product_discount = (
        original_price
        * Decimal(product.discount_percentage)
        / Decimal("100")
    )

    product_price = original_price - product_discount

    now = timezone.now()

    offers = Offer.objects.filter(
        is_active=True,
        start_date__lte=now,
        expiry_date__gte=now
    ).filter(
        Q(product=product)
        | Q(category=product.category)
    )

    best_offer_price = original_price

    for offer in offers:

        if offer.discount_type == "percentage":

            discount = (
                original_price
                * offer.discount_value
                / Decimal("100")
            )

            if offer.maximum_discount is not None:
                discount = min(
                    discount,
                    offer.maximum_discount
                )

        else:
            discount = offer.discount_value

        discount = min(discount, original_price)

        offer_price = original_price - discount

        if offer_price < best_offer_price:
            best_offer_price = offer_price

    final_price = min(
        product_price,
        best_offer_price
    )

    return final_price.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


def get_shipping_charge(subtotal):
    store_settings = StoreSetting.objects.first()
    if not store_settings:
        return Decimal("0.00"), Decimal("0.00")

    delivery_charge = Decimal(str(store_settings.shipping_charge or 0))
    free_delivery_minimum = Decimal(str(store_settings.free_shipping_minimum or 0))
    charge = Decimal("0.00") if free_delivery_minimum > 0 and subtotal >= free_delivery_minimum else delivery_charge
    return charge, free_delivery_minimum


def get_razorpay_client():

    key_id = getattr(settings, "RAZORPAY_KEY_ID", None)
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", None)

    if not key_id or not key_secret:
        raise ValueError(
            "Razorpay credentials are not configured."
        )

    return razorpay.Client(
        auth=(key_id, key_secret)
    )


def outstanding_refund_amount(order, exclude_refund_id=None):
    refunds = order.refunds.exclude(status="failed")
    if exclude_refund_id:
        refunds = refunds.exclude(pk=exclude_refund_id)
    reserved = refunds.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
    return max(Decimal("0.00"), order.total_amount - reserved)


def create_refund_record(
    order,
    note="",
    amount=None,
    source_key=None,
    return_request=None,
    cancellation_request=None,
):
    if not source_key:
        raise ValueError("A unique refund source key is required.")

    amount = amount if amount is not None else outstanding_refund_amount(order)
    amount = Decimal(amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if amount <= 0:
        return None

    refund, _ = Refund.objects.get_or_create(
        source_key=source_key,
        defaults={
            "order": order,
            "user": order.user,
            "amount": amount,
            "status": "pending",
            "admin_note": note,
            "return_request": return_request,
            "cancellation_request": cancellation_request,
        }
    )
    return refund


def item_refund_amount(order, order_item, quantity):
    item_gross = (order_item.price * quantity).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    if not order.subtotal:
        return item_gross
    discount_share = (
        order.discount_amount * item_gross / order.subtotal
    ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return max(Decimal("0.00"), item_gross - discount_share)


# ==========================================
# COUPON USAGE HELPER
# ==========================================

def record_coupon_usage(order):

    if not order.coupon_id:
        return

    with transaction.atomic():

        coupon = Coupon.objects.select_for_update().get(
            pk=order.coupon_id
        )

        usage, created = CouponUsage.objects.get_or_create(
            coupon=coupon,
            user=order.user,
            order=order
        )

        if created:

            Coupon.objects.filter(
                pk=coupon.pk
            ).update(
                used_count=F("used_count") + 1
            )


# ==========================================
# CLEAR ORDERED CART ITEMS
# ==========================================

def clear_ordered_cart_items(order):

    if order.direct_purchase:
        return

    cart = Cart.objects.filter(
        user=order.user
    ).first()

    if not cart:
        return

    for item in order.items.all():
        purchased_quantity = max(0, item.quantity - item.cancelled_quantity)
        if purchased_quantity <= 0:
            continue

        CartItem.objects.filter(
            cart=cart,
            product_id=item.product_id,
            quantity__gte=purchased_quantity
        ).update(
            quantity=F("quantity") - purchased_quantity
        )

        CartItem.objects.filter(
            cart=cart,
            product_id=item.product_id,
            quantity=0
        ).delete()


# ==========================================
# STOCK DEDUCTION
# ==========================================

def deduct_order_stock(order):

    with transaction.atomic():

        locked_order = Order.objects.select_for_update().get(
            pk=order.pk
        )

        if locked_order.stock_deducted:
            return True, None

        if locked_order.stock_restored:
            return False, "Stock was already restored."

        order_items = list(
            locked_order.items.select_related("product").order_by(
                "product_id"
            )
        )

        for item in order_items:

            quantity_to_deduct = max(0, item.quantity - item.cancelled_quantity)
            if quantity_to_deduct <= 0:
                continue

            if not item.product_id:
                return False, item.product_name

            product = Product.objects.select_for_update().get(
                pk=item.product_id
            )

            if product.stock < quantity_to_deduct:
                return False, product.name

        for item in order_items:

            quantity_to_deduct = max(0, item.quantity - item.cancelled_quantity)
            if quantity_to_deduct <= 0:
                continue

            Product.objects.filter(
                pk=item.product_id
            ).update(
                stock=F("stock") - quantity_to_deduct
            )

        locked_order.stock_deducted = True
        locked_order.stock_restored = False

        locked_order.save(
            update_fields=[
                "stock_deducted",
                "stock_restored",
                "updated_at",
            ]
        )

        order.stock_deducted = True
        order.stock_restored = False

        return True, None


# ==========================================
# STOCK RESTORATION
# ==========================================

def restore_order_stock(order):

    with transaction.atomic():

        locked_order = Order.objects.select_for_update().get(
            pk=order.pk
        )

        if not locked_order.stock_deducted:
            return True

        if locked_order.stock_restored:
            return True

        order_items = list(
            locked_order.items.select_related("product").order_by(
                "product_id"
            )
        )

        for item in order_items:
            restock_quantity = max(0, item.quantity - item.stock_restored_quantity)
            if not restock_quantity:
                continue
            if item.product_id:
                Product.objects.filter(pk=item.product_id).update(
                    stock=F("stock") + restock_quantity
                )
            item.stock_restored_quantity += restock_quantity
            item.save(update_fields=["stock_restored_quantity"])

        locked_order.stock_restored = True

        locked_order.save(
            update_fields=[
                "stock_restored",
                "updated_at",
            ]
        )

        order.stock_restored = True

        return True


def restore_order_item_stock(order_item, quantity):
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_item.order_id)
        if not order.stock_deducted or order.stock_restored:
            return

        item = OrderItem.objects.select_for_update().get(pk=order_item.pk)
        restock_quantity = min(
            max(0, quantity),
            max(0, item.quantity - item.stock_restored_quantity),
        )
        if restock_quantity:
            if item.product_id:
                Product.objects.filter(pk=item.product_id).update(
                    stock=F("stock") + restock_quantity
                )
            item.stock_restored_quantity += restock_quantity
            item.save(update_fields=["stock_restored_quantity"])

        if not order.items.filter(stock_restored_quantity__lt=F("quantity")).exists():
            order.stock_restored = True
            order.save(update_fields=["stock_restored", "updated_at"])


def update_refunded_payment_status(order):
    completed_total = order.refunds.filter(status="completed").aggregate(
        total=Sum("amount")
    )["total"] or Decimal("0.00")
    if completed_total > 0:
        order.payment_status = (
            "refunded" if completed_total >= order.total_amount
            else "partially_refunded"
        )
        order.save(update_fields=["payment_status", "updated_at"])


def credit_return_refund_to_wallet(refund):
    wallet_transaction, _ = WalletTransaction.objects.get_or_create(
        refund=refund,
        defaults={
            "user": refund.user,
            "transaction_type": "credit",
            "amount": refund.amount,
            "description": f"Return refund for order #{refund.order.order_number}",
        },
    )
    refund.status = "completed"
    refund.refund_method = "wallet"
    refund.refund_reference = f"WALLET-{wallet_transaction.pk}"
    refund.save(update_fields=["status", "refund_method", "refund_reference", "updated_at"])
    update_refunded_payment_status(refund.order)
    return wallet_transaction
def debit_wallet_for_order(user, order):
    # Lock the user row to prevent simultaneous wallet spending
    locked_user = user.__class__.objects.select_for_update().get(
        pk=user.pk
    )

    # Get wallet credit and debit totals
    balance_data = WalletTransaction.objects.filter(
        user=locked_user
    ).aggregate(
        credits=models.Sum(
            "amount",
            filter=models.Q(transaction_type="credit")
        ),
        debits=models.Sum(
            "amount",
            filter=models.Q(transaction_type="debit")
        ),
    )

    credits = balance_data["credits"] or Decimal("0.00")
    debits = balance_data["debits"] or Decimal("0.00")

    balance = credits - debits

    # Check wallet balance
    if balance < order.total_amount:
        raise ValidationError("Insufficient wallet balance.")

    # Create only one debit transaction for this order
    wallet_transaction, created = WalletTransaction.objects.get_or_create(
        order=order,
        defaults={
            "user": locked_user,
            "transaction_type": "debit",
            "amount": order.total_amount,
            "description": f"Payment for order #{order.order_number}",
        },
    )

    if not created:
        if (
            wallet_transaction.transaction_type != "debit"
            or wallet_transaction.amount != order.total_amount
        ):
            raise ValidationError("Invalid wallet transaction.")

    return wallet_transaction


# ==========================================
# CHECKOUT SUMMARY
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def checkout_summary(request):

    product_id = request.query_params.get('product_id')
    if product_id:
        try:
            quantity = int(request.query_params.get('quantity', 1))
            if quantity < 1 or quantity > 10:
                raise ValueError
            product = Product.objects.get(
                pk=product_id,
                is_deleted=False,
                is_published=True,
            )
        except (Product.DoesNotExist, ValueError, TypeError):
            return Response(
                {"error": "This product is unavailable for direct purchase."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if product.stock < quantity:
            return Response(
                {"error": f"Only {product.stock} items are available."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        price = get_discounted_price(product)
        subtotal = price * quantity
        shipping_charge, free_shipping_minimum = get_shipping_charge(subtotal)
        primary_image = product.images.filter(is_primary=True).first()
        image = request.build_absolute_uri(primary_image.image.url) if primary_image else None
        return Response({
            "items": [{
                "id": f"direct-{product.id}",
                "product": product.id,
                "product_name": product.name,
                "product_price": product.price,
                "discount_percentage": product.discount_percentage,
                "quantity": quantity,
                "image": image,
                "subtotal": subtotal,
            }],
            "subtotal": subtotal,
            "shipping_charge": shipping_charge,
            "free_shipping_minimum": free_shipping_minimum,
            "total_amount": subtotal + shipping_charge,
        })

    cart = Cart.objects.filter(
        user=request.user
    ).first()

    if not cart:
        return Response({
            "items": [],
            "subtotal": "0.00",
            "shipping_charge": "0.00",
            "free_shipping_minimum": "0.00",
            "total_amount": "0.00",
        })

    cart_items = CartItem.objects.filter(
        cart=cart
    ).select_related("product")

    serializer = CheckoutItemSerializer(
        cart_items,
        many=True,
        context={"request": request}
    )

    subtotal = sum(
        (
            get_discounted_price(item.product) * item.quantity
            for item in cart_items
        ),
        Decimal("0.00")
    )

    shipping_charge, free_shipping_minimum = get_shipping_charge(subtotal)

    total_amount = subtotal + shipping_charge

    return Response({
        "items": serializer.data,
        "subtotal": subtotal,
        "shipping_charge": shipping_charge,
        "free_shipping_minimum": free_shipping_minimum,
        "total_amount": total_amount,
    })


# ==========================================
# PLACE ORDER
# ==========================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def place_order(request):

    if getattr(request.user, "is_blocked", False):
        return Response(
            {"error": "Your account is blocked."},
            status=status.HTTP_403_FORBIDDEN
        )

    address_id = request.data.get("address_id")
    payment_method = request.data.get("payment_method")
    direct_product_id = request.data.get("product_id")
    direct_purchase = bool(direct_product_id)

    coupon_code = (
        request.data.get("coupon_code") or ""
    ).strip().upper()

    idempotency_key = (
        request.headers.get("Idempotency-Key")
        or request.data.get("idempotency_key")
    )

    if not idempotency_key:
        return Response(
            {"error": "Idempotency key is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if payment_method not in ["cod", "razorpay", "wallet"]:
        return Response(
            {"error": "Invalid payment method."},
            status=status.HTTP_400_BAD_REQUEST
        )

    address = get_object_or_404(
        Address,
        pk=address_id,
        user=request.user
    )

    try:

        with transaction.atomic():

            # ==================================
            # IDEMPOTENCY CHECK
            # ==================================

            attempt, created = CheckoutAttempt.objects.get_or_create(
                user=request.user,
                idempotency_key=idempotency_key
            )

            attempt = CheckoutAttempt.objects.select_for_update().get(
                pk=attempt.pk
            )

            if not created and attempt.order_id:
                return Response(
                    OrderSerializer(attempt.order).data,
                    status=status.HTTP_200_OK
                )

            # ==================================
            # GET CART / DIRECT PURCHASE
            # ==================================

            cart = None

            if direct_purchase:

                try:
                    direct_quantity = int(
                        request.data.get("quantity", 1)
                    )
                except (TypeError, ValueError):
                    raise ValidationError(
                        "Quantity must be a whole number."
                    )

                if direct_quantity < 1 or direct_quantity > 10:
                    raise ValidationError(
                        "Quantity must be between 1 and 10."
                    )

                direct_product = Product.objects.select_for_update().filter(
                    pk=direct_product_id,
                    is_deleted=False,
                    is_published=True,
                ).first()

                if not direct_product:
                    raise ValidationError(
                        "This product is unavailable for purchase."
                    )

                cart_items = [
                    SimpleNamespace(
                        product_id=direct_product.id,
                        product=direct_product,
                        quantity=direct_quantity,
                    )
                ]

            else:

                cart = Cart.objects.select_for_update().filter(
                    user=request.user
                ).first()

                if not cart:
                    raise ValidationError("Cart is empty.")

                cart_items = list(
                    CartItem.objects.filter(
                        cart=cart
                    ).select_related("product").order_by("product_id")
                )

            if not cart_items:
                raise ValidationError("Cart is empty.")

            # ==================================
            # CALCULATE SUBTOTAL
            # ==================================

            subtotal = Decimal("0.00")

            for item in cart_items:

                product = (
                    item.product
                    if direct_purchase
                    else Product.objects.select_for_update().get(
                        pk=item.product_id
                    )
                )

                item.product = product

                if product.is_deleted or not product.is_published:
                    raise ValidationError(
                        f"{product.name} is not available."
                    )

                if product.stock < item.quantity:
                    raise ValidationError(
                        f"Insufficient stock for {product.name}."
                    )

                subtotal += (
                    get_discounted_price(product) * item.quantity
                )

            # ==================================
            # SHIPPING
            # ==================================

            shipping_charge, _ = get_shipping_charge(subtotal)

                        # ==================================
            # COUPON
            # ==================================

            coupon = None
            discount_amount = Decimal("0.00")

            if coupon_code:

                try:
                    coupon = Coupon.objects.select_for_update().get(
                        code__iexact=coupon_code
                    )

                except Coupon.DoesNotExist:
                    raise ValidationError("Invalid coupon code.")

                if not coupon.is_valid:
                    raise ValidationError(
                        "This coupon is expired or inactive."
                    )

                if subtotal < coupon.minimum_order_amount:
                    raise ValidationError(
                        "Minimum order amount not reached."
                    )

                user_usage_count = CouponUsage.objects.filter(
                    coupon=coupon,
                    user=request.user
                ).count()

                if user_usage_count >= coupon.per_user_limit:
                    raise ValidationError(
                        "You have already used this coupon "
                        "the maximum number of times."
                    )

                if coupon.discount_type == "percentage":

                    discount_amount = (
                        subtotal * coupon.discount_value
                        / Decimal("100")
                    )

                    if coupon.maximum_discount is not None:
                        discount_amount = min(
                            discount_amount,
                            coupon.maximum_discount
                        )

                else:
                    discount_amount = coupon.discount_value

                # Keep at least ₹1 payable from the product subtotal
                maximum_discount = max(
                    Decimal("0.00"),
                    subtotal - Decimal("1.00")
                )

                discount_amount = min(
                    discount_amount,
                    maximum_discount
                ).quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

            total_amount = (
                subtotal + shipping_charge - discount_amount
            )

            if total_amount <= Decimal("0.00"):
                raise ValidationError(
                    "The final order amount must be greater than ₹0."
                )

            # ==================================
            # CREATE ORDER
            # ==================================

            order = Order.objects.create(
                user=request.user,
                payment_method=payment_method,
                subtotal=subtotal,
                shipping_charge=shipping_charge,
                tax_amount=Decimal("0.00"),
                discount_amount=discount_amount,
                total_amount=total_amount,
                coupon=coupon,
                coupon_code=coupon_code if coupon else "",
                direct_purchase=direct_purchase,
                delivery_name=address.full_name,
                delivery_phone=address.phone,
                delivery_address=(
                    address.address_line1 + "\n" + address.address_line2
                    if address.address_line2
                    else address.address_line1
                ),
                delivery_city=address.city,
                delivery_state=address.state,
                delivery_pincode=address.postal_code,
            )

            # ==================================
            # CREATE ORDER ITEMS
            # ==================================

            for item in cart_items:

                product = item.product

                primary_image = product.images.filter(
                    is_primary=True
                ).first()

                image_url = (
                    primary_image.image.url
                    if primary_image
                    else ""
                )

                price = get_discounted_price(product)

                OrderItem.objects.create(
                    order=order,
                    product=product,
                    product_name=product.name,
                    product_image=image_url,
                    quantity=item.quantity,
                    price=price,
                    subtotal=price * item.quantity,
                )

            # ==================================
            # COD PAYMENT
            # ==================================

            if payment_method == "cod":

                success, unavailable = deduct_order_stock(order)

                if not success:
                    raise ValidationError(
                        f"Insufficient stock for {unavailable}."
                    )

                if coupon:
                    record_coupon_usage(order)

                if not direct_purchase:
                    cart.items.all().delete()

            # ==================================
            # WALLET PAYMENT
            # ==================================

            elif payment_method == "wallet":

                success, unavailable = deduct_order_stock(order)

                if not success:
                    raise ValidationError(
                        f"Insufficient stock for {unavailable}."
                    )

                debit_wallet_for_order(
                    request.user,
                    order
                )

                order.payment_status = "paid"
                order.order_status = "confirmed"

                order.save(
                    update_fields=[
                        "payment_status",
                        "order_status",
                        "updated_at",
                    ]
                )

                if coupon:
                    record_coupon_usage(order)

                if not direct_purchase:
                    cart.items.all().delete()

            # ==================================
            # RAZORPAY PAYMENT
            # ==================================

            # Razorpay payment is handled separately.
            # Stock deduction and coupon usage happen
            # after successful payment verification.

            # ==================================
            # SAVE CHECKOUT ATTEMPT
            # ==================================

            attempt.order = order
            attempt.save(update_fields=["order"])

        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED
        )

    except ValidationError as error:

        return Response(
            {"error": error.detail},
            status=status.HTTP_400_BAD_REQUEST
        )

# ==========================================
# CUSTOMER - MY ORDERS
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def my_orders(request):

    orders = Order.objects.filter(
        user=request.user
    ).prefetch_related("items")

    paginator = PageNumberPagination()
    paginator.page_size = 10

    result_page = paginator.paginate_queryset(
        orders,
        request
    )

    serializer = OrderSerializer(
        result_page,
        many=True
    )

    return paginator.get_paginated_response(
        serializer.data
    )


# ==========================================
# CUSTOMER - ORDER DETAILS
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def order_details(request, pk):

    order = get_object_or_404(
        Order.objects.prefetch_related("items"),
        pk=pk,
        user=request.user
    )

    return Response(OrderSerializer(order).data)


# ==========================================
# CUSTOMER - CANCEL ORDER
# ==========================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def cancel_order(request, pk):

    reason = request.data.get(
        "reason",
        "Cancelled by customer"
    )

    item_id = request.data.get("item_id")
    requested_quantity = request.data.get("quantity")

    with transaction.atomic():

        order = get_object_or_404(
            Order.objects.select_for_update(),
            pk=pk,
            user=request.user
        )

        if order.order_status not in [
            "pending",
            "confirmed",
            "shipped",
            "out_for_delivery",
        ]:
            return Response(
                {"error": "This order cannot be cancelled now."},
                status=status.HTTP_400_BAD_REQUEST
            )

        is_paid = order.payment_status in [
            "paid",
            "partially_refunded"
        ]

        # ==================================
        # PARTIAL ITEM CANCELLATION
        # ==================================

        if item_id:

            if order.order_status not in ["pending", "confirmed"]:
                return Response(
                    {
                        "error": (
                            "Individual items can only be "
                            "cancelled before dispatch."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            if (
                order.payment_method == "razorpay"
                and not is_paid
                and order.razorpay_order_id
            ):
                return Response(
                    {
                        "error": (
                            "This online payment has already started. "
                            "Cancel the full order instead."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            try:
                quantity = int(requested_quantity)

            except (TypeError, ValueError):
                return Response(
                    {"error": "Choose a valid item quantity."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            item = get_object_or_404(
                OrderItem.objects.select_for_update(),
                pk=item_id,
                order=order,
            )

            available_quantity = max(
                0,
                item.quantity
                - item.cancelled_quantity
                - item.returned_quantity
            )

            if quantity < 1 or quantity > available_quantity:
                return Response(
                    {
                        "error": (
                            "The selected item quantity is "
                            "no longer available to cancel."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            cancellation = CancellationRequest.objects.create(
                order=order,
                order_item=item,
                user=request.user,
                quantity=quantity,
                reason=reason,
            )

            old_subtotal = order.subtotal

            item_subtotal = (
                item.price * quantity
            ).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            discount_share = (
                (
                    order.discount_amount
                    * item_subtotal
                    / old_subtotal
                ).quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )
                if old_subtotal
                else Decimal("0.00")
            )

            item.cancelled_quantity += quantity

            item.save(
                update_fields=["cancelled_quantity"]
            )

            if order.stock_deducted:
                restore_order_item_stock(item, quantity)

            order_remaining = sum(
                max(
                    0,
                    entry.quantity
                    - entry.cancelled_quantity
                    - entry.returned_quantity
                )
                for entry in order.items.all()
            )

            all_items_cancelled = order_remaining == 0

            if not is_paid:

                order.subtotal = max(
                    Decimal("0.00"),
                    old_subtotal - item_subtotal
                )

                order.discount_amount = max(
                    Decimal("0.00"),
                    order.discount_amount - discount_share
                )

                order.shipping_charge = (
                    Decimal("0.00")
                    if order_remaining == 0
                    else get_shipping_charge(order.subtotal)[0]
                )

                order.total_amount = max(
                    Decimal("0.00"),
                    order.subtotal
                    + order.shipping_charge
                    - order.discount_amount,
                )

            if all_items_cancelled:

                order.order_status = "cancelled"
                order.cancellation_reason = reason

                if order.stock_deducted:
                    restore_order_stock(order)

            # ==================================
            # IMMEDIATE RAZORPAY WALLET REFUND
            # ==================================

            if is_paid:

                refund_amount = (
                    outstanding_refund_amount(order)
                    if all_items_cancelled
                    else item_refund_amount(
                        order,
                        item,
                        quantity
                    )
                )

                refund = create_refund_record(
                    order,
                    "Partial item cancellation. Refund credited to wallet.",
                    amount=refund_amount,
                    source_key=f"item-cancel-{cancellation.id}",
                    cancellation_request=cancellation,
                )

                if (
                    order.payment_method == "razorpay"
                    and refund
                    and refund.status != "completed"
                ):
                    credit_return_refund_to_wallet(refund)

        # ==================================
        # FULL ORDER CANCELLATION
        # ==================================

        else:

            order_items = list(
                order.items.select_for_update().order_by("product_id")
            )

            for item in order_items:

                quantity = max(
                    0,
                    item.quantity
                    - item.cancelled_quantity
                    - item.returned_quantity
                )

                if quantity <= 0:
                    continue

                CancellationRequest.objects.create(
                    order=order,
                    order_item=item,
                    user=request.user,
                    quantity=quantity,
                    reason=reason,
                )

                item.cancelled_quantity += quantity

                item.save(
                    update_fields=["cancelled_quantity"]
                )

            order.order_status = "cancelled"
            order.cancellation_reason = reason

            if order.stock_deducted and not order.stock_restored:
                restore_order_stock(order)

            # ==================================
            # IMMEDIATE RAZORPAY WALLET REFUND
            # ==================================

            if is_paid:

                refund = create_refund_record(
                    order,
                    "Order cancelled by customer. Refund credited to wallet.",
                    source_key=f"order-cancel-{order.pk}",
                )

                if (
                    order.payment_method == "razorpay"
                    and refund
                    and refund.status != "completed"
                ):
                    credit_return_refund_to_wallet(refund)

        # ==================================
        # SAVE ORDER
        # ==================================

        order.save(
            update_fields=[
                "order_status",
                "cancellation_reason",
                "subtotal",
                "shipping_charge",
                "discount_amount",
                "total_amount",
                "updated_at",
            ]
        )

    return Response({
        "message": (
            "Selected item quantity cancelled."
            if item_id
            else "Order cancelled successfully."
        ),
        "order": OrderSerializer(order).data,
    })

# ==========================================
# CUSTOMER - CREATE PARTIAL / FULL RETURN REQUEST
# ==========================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def return_order(request, pk=None):

    order_id = pk or request.data.get("order_id")
    reason = str(request.data.get("reason", "")).strip()

    item_id = request.data.get("item_id")
    quantity = request.data.get("quantity")

    if not order_id:
        return Response(
            {"error": "Order ID is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not reason:
        return Response(
            {"error": "Return reason is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    order = get_object_or_404(
        Order,
        pk=order_id,
        user=request.user
    )

    if order.order_status != "delivered":
        return Response(
            {"error": "Only delivered orders can be returned."},
            status=status.HTTP_400_BAD_REQUEST
        )

    # ==================================
    # PARTIAL RETURN
    # ==================================

    if item_id:

        order_item = get_object_or_404(
            OrderItem,
            pk=item_id,
            order=order
        )

        try:
            return_quantity = int(quantity)
        except (TypeError, ValueError):
            return Response(
                {"error": "Valid return quantity is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        already_returned = (
            ReturnRequest.objects.filter(
                order_item=order_item,
                status__in=["pending", "approved"]
            ).aggregate(
                total=models.Sum("quantity")
            )["total"] or 0
        )

        available_quantity = (
            order_item.quantity
            - order_item.cancelled_quantity
            - order_item.returned_quantity
            - already_returned
        )

        if return_quantity < 1 or return_quantity > available_quantity:
            return Response(
                {
                    "error": (
                        f"Only {available_quantity} item(s) "
                        "available for return."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        return_request = ReturnRequest.objects.create(
            order=order,
            order_item=order_item,
            user=request.user,
            quantity=return_quantity,
            reason=reason
        )

    # ==================================
    # FULL ORDER RETURN
    # ==================================

    else:

        order_items = order.items.all()

        created_requests = []

        for order_item in order_items:

            already_returned = (
                ReturnRequest.objects.filter(
                    order_item=order_item,
                    status__in=["pending", "approved"]
                ).aggregate(
                    total=models.Sum("quantity")
                )["total"] or 0
            )

            available_quantity = (
                order_item.quantity
                - order_item.cancelled_quantity
                - order_item.returned_quantity
                - already_returned
            )

            if available_quantity > 0:

                created_requests.append(
                    ReturnRequest.objects.create(
                        order=order,
                        order_item=order_item,
                        user=request.user,
                        quantity=available_quantity,
                        reason=reason
                    )
                )

        if not created_requests:
            return Response(
                {"error": "No items are available for return."},
                status=status.HTTP_400_BAD_REQUEST
            )

        return_request = created_requests[0]

    return Response(
        {
            "message": "Return request submitted successfully.",
            "return_request": ReturnRequestSerializer(
                return_request
            ).data
        },
        status=status.HTTP_201_CREATED
    )
# ==========================================
# CUSTOMER - MY RETURN REQUESTS
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def my_return_requests(request):

    returns = ReturnRequest.objects.filter(
        user=request.user
    ).select_related("order", "order_item")

    return Response(
        ReturnRequestSerializer(returns, many=True).data
    )


# ==========================================
# CUSTOMER - MY REFUNDS
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def my_refunds(request):

    refunds = Refund.objects.filter(
        user=request.user
    ).select_related("order")

    return Response(
        RefundSerializer(refunds, many=True).data
    )


@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def my_wallet(request):
    transactions = WalletTransaction.objects.filter(
    user=request.user
).select_related(
    "refund",
    "refund__order",
    "order"
)
    balance = transactions.aggregate(
        credits=Sum("amount", filter=models.Q(transaction_type="credit")),
        debits=Sum("amount", filter=models.Q(transaction_type="debit")),
    )
    credits = balance["credits"] or Decimal("0.00")
    debits = balance["debits"] or Decimal("0.00")
    return Response({
        "balance": str(credits - debits),
        "transactions": [{
            "id": entry.id,
            "type": entry.transaction_type,
            "amount": str(entry.amount),
            "description": entry.description,
            "order_number": (
    entry.order.order_number if entry.order_id
    else entry.refund.order.order_number if entry.refund_id
    else ""
),
            "created_at": entry.created_at,
        } for entry in transactions],
    })


# ==========================================
# ADMIN - ORDER LIST
# ==========================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_orders(request):

    orders = Order.objects.all().prefetch_related("items")

    search = request.GET.get("search", "").strip()
    order_status = request.GET.get("status", "").strip()
    payment_status = request.GET.get("payment_status", "").strip()

    if search:
        orders = orders.filter(
            Q(order_number__icontains=search)
            | Q(delivery_name__icontains=search)
            | Q(delivery_phone__icontains=search)
            | Q(user__email__icontains=search)
        )

    if order_status:
        orders = orders.filter(order_status=order_status)

    if payment_status:
        orders = orders.filter(payment_status=payment_status)

    paginator = PageNumberPagination()
    paginator.page_size = 10

    page = paginator.paginate_queryset(orders, request)

    serializer = OrderSerializer(page, many=True)

    return paginator.get_paginated_response(serializer.data)


# ==========================================
# ADMIN - UPDATE ORDER STATUS
# ==========================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def update_order_status(request, pk):

    new_status = request.data.get("order_status")

    valid_statuses = dict(Order.ORDER_STATUS_CHOICES)

    if new_status not in valid_statuses:
        return Response(
            {"error": "Invalid order status."},
            status=status.HTTP_400_BAD_REQUEST
        )

    allowed_transitions = {
        "pending": ["confirmed", "delivered", "cancelled"],
        "confirmed": ["shipped", "delivered", "cancelled"],
        "shipped": ["out_for_delivery", "delivered", "cancelled"],
        "out_for_delivery": ["delivered", "cancelled"],
        "delivered": [],
        "cancelled": [],
    }

    with transaction.atomic():

        order = get_object_or_404(
            Order.objects.select_for_update(),
            pk=pk
        )

        if new_status == order.order_status:
            return Response(
                {"message": "Order already has this status."}
            )

        if new_status not in allowed_transitions[order.order_status]:
            return Response(
                {"error": "Invalid order status transition."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if (
    order.payment_method == "razorpay"
    and order.payment_status not in ["paid", "partially_refunded"]
    and new_status in [
        "shipped",
        "out_for_delivery",
        "delivered",
    ]
):
            return Response(
                {"error": "Payment must be completed first."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == "cancelled":

            if order.stock_deducted and not order.stock_restored:
                restore_order_stock(order)

            if order.payment_status in ["paid", "partially_refunded"]:
                create_refund_record(
                    order,
                    "Order cancelled by admin. Refund pending.",
                    source_key=f"order-cancel-{order.pk}",
                )

            order.cancellation_reason = request.data.get(
                "cancellation_reason",
                "Cancelled by admin"
            )

        order.order_status = new_status

        if (
            new_status == "delivered"
            and order.payment_method == "cod"
            and order.payment_status == "pending"
        ):
            order.payment_status = "paid"

        order.save(
            update_fields=[
                "order_status",
                "payment_status",
                "cancellation_reason",
                "updated_at",
            ]
        )

    return Response({
        "message": "Order status updated successfully.",
        "order": OrderSerializer(order).data,
    })


# ==========================================
# ADMIN - ORDER STATISTICS
# ==========================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_order_stats(request):

    stats = Order.objects.aggregate(
        total_orders=Count("id"),
        pending_orders=Count(
            "id",
            filter=Q(order_status="pending")
        ),
        confirmed_orders=Count(
            "id",
            filter=Q(order_status="confirmed")
        ),
        shipped_orders=Count(
            "id",
            filter=Q(order_status="shipped")
        ),
        delivered_orders=Count(
            "id",
            filter=Q(order_status="delivered")
        ),
        cancelled_orders=Count(
            "id",
            filter=Q(order_status="cancelled")
        ),
    )

    return Response(stats)


# ==========================================
# ADMIN - RETURN REQUEST LIST
# ==========================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_return_requests(request):

    returns = ReturnRequest.objects.select_related(
        "order",
        "user"
    ).all()

    return_status = request.GET.get("status")

    if return_status:
        returns = returns.filter(status=return_status)

    return Response(
        ReturnRequestSerializer(returns, many=True).data
    )


@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_cancellation_requests(request):
    cancellations = CancellationRequest.objects.select_related(
        "order", "order_item", "user"
    ).all()
    return Response(CancellationRequestSerializer(cancellations, many=True).data)


# ==========================================
# ADMIN - MANAGE RETURN REQUEST
# ==========================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def manage_return_request(request, pk):

    new_status = request.data.get("status")
    admin_note = request.data.get("admin_note", "")

    if new_status not in ["approved", "rejected", "completed"]:
        return Response(
            {"error": "Invalid return status."},
            status=status.HTTP_400_BAD_REQUEST
        )

    with transaction.atomic():

        return_request = get_object_or_404(
            ReturnRequest.objects.select_for_update(),
            pk=pk
        )

        order = Order.objects.select_for_update().get(
            pk=return_request.order_id
        )

        if order.order_status != "delivered":
            return Response(
                {"error": "Returns can only be approved for delivered orders."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if order.payment_status not in ["pending", "paid", "partially_refunded"]:
            return Response(
                {"error": "Return processing requires a pending or paid order."},
                status=status.HTTP_400_BAD_REQUEST
            )

        allowed_transitions = {
            "pending": ["approved", "rejected"],
            "approved": ["completed"],
            "rejected": [],
            "completed": [],
        }

        if new_status not in allowed_transitions[return_request.status]:
            return Response(
                {"error": "Invalid return status transition."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status == "completed":
            if return_request.order_item_id:
                item = OrderItem.objects.select_for_update().get(
                    pk=return_request.order_item_id
                )
                restore_order_item_stock(item, return_request.quantity)
                item.returned_quantity += return_request.quantity
                item.save(update_fields=["returned_quantity"])
                refund_amount = item_refund_amount(
                    order, item, return_request.quantity
                )
            else:
                if order.stock_deducted and not order.stock_restored:
                    restore_order_stock(order)
                refund_amount = outstanding_refund_amount(order)

            if order.payment_status in ["paid", "partially_refunded"]:
                refund = create_refund_record(
                    order,
                    "Approved return received. Refund credited to customer wallet.",
                    amount=min(refund_amount, outstanding_refund_amount(order)),
                    source_key=f"return-{return_request.id}",
                    return_request=return_request,
                )
                if refund:
                    credit_return_refund_to_wallet(refund)

        return_request.status = new_status
        return_request.admin_note = admin_note

        return_request.save(
            update_fields=[
                "status",
                "admin_note",
                "updated_at",
            ]
        )

    return Response({
        "message": "Return request updated successfully.",
        "return_request": ReturnRequestSerializer(
            return_request
        ).data,
    })


# ==========================================
# ADMIN - REFUND LIST
# ==========================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def admin_refunds(request):

    refunds = Refund.objects.select_related(
        "order",
        "user",
        "return_request",
        "cancellation_request",
        "return_request__order_item",
        "cancellation_request__order_item",
    ).all()

    refund_status = request.GET.get("status")

    if refund_status:
        refunds = refunds.filter(status=refund_status)

    return Response(
        RefundSerializer(refunds, many=True).data
    )

# ==========================================
# ADMIN - MANAGE REFUND
# ==========================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAdminUser])
def manage_refund(request, pk):

    admin_note = request.data.get("admin_note", "")
    requested_status = request.data.get("status")
    refund_reference = str(
        request.data.get("refund_reference", "")
    ).strip()

    refund_method = request.data.get("refund_method", "razorpay")

    razorpay_client = None

    if requested_status not in ["processing", "completed"]:
        return Response(
            {"error": "Choose a valid refund processing action."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        requested_amount = Decimal(
            str(request.data.get("amount"))
        )
    except (InvalidOperation, TypeError, ValueError):
        return Response(
            {"error": "Enter a valid refund amount."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not requested_amount.is_finite() or requested_amount <= 0:
        return Response(
            {"error": "Refund amount must be greater than zero."},
            status=status.HTTP_400_BAD_REQUEST
        )

    with transaction.atomic():

        refund = get_object_or_404(
            Refund.objects.select_for_update(),
            pk=pk
        )

        order = Order.objects.select_for_update().get(
            pk=refund.order_id
        )

        if refund.status in ["processing", "completed"]:
            return Response(
                {"error": "This refund is already processing or completed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if refund.refund_reference:
            return Response(
                {
                    "error": (
                        "A previous refund request has a reference. "
                        "Check the payment dashboard before retrying."
                    )
                },
                status=status.HTTP_409_CONFLICT
            )

        if order.payment_status not in ["paid", "partially_refunded"]:
            return Response(
                {"error": "Only paid orders can be refunded."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check remaining refundable amount
        if requested_amount > outstanding_refund_amount(order, refund.id):
            return Response(
                {
                    "error": (
                        "Refund amount exceeds the remaining "
                        "refundable order balance."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Return must be completed before its refund
        if (
            refund.return_request_id
            and refund.return_request.status != "completed"
        ):
            return Response(
                {
                    "error": (
                        "Approve the return and confirm receipt "
                        "before processing its refund."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # ==================================
        # REFUND TO CUSTOMER WALLET
        # ==================================

        if refund_method == "wallet":

            if requested_status != "completed":
                return Response(
                    {
                        "error": (
                            "Wallet refunds must be completed directly."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            refund.amount = requested_amount
            refund.admin_note = admin_note

            refund.save(
                update_fields=[
                    "amount",
                    "admin_note",
                    "updated_at",
                ]
            )

            wallet_transaction = credit_return_refund_to_wallet(refund)

            return Response({
                "message": "Refund successfully credited to customer wallet.",
                "wallet_transaction_id": wallet_transaction.id,
                "wallet_amount": str(wallet_transaction.amount),
                "refund": RefundSerializer(refund).data,
            })

        # ==================================
        # COD MANUAL REFUND
        # ==================================

        if order.payment_method != "razorpay":

            if requested_status != "completed":
                return Response(
                    {
                        "error": (
                            "For cash-on-delivery orders, send the refund "
                            "manually and record it as completed."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            if not refund_reference:
                return Response(
                    {
                        "error": (
                            "Enter the UPI or bank transfer reference "
                            "for the manual refund."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            refund.amount = requested_amount
            refund.status = "completed"
            refund.refund_reference = refund_reference
            refund.admin_note = admin_note

            refund.save(
                update_fields=[
                    "amount",
                    "status",
                    "refund_reference",
                    "admin_note",
                    "updated_at",
                ]
            )

            update_refunded_payment_status(order)

            return Response({
                "message": "Manual refund recorded.",
                "refund": RefundSerializer(refund).data,
            })

        # ==================================
        # RAZORPAY REFUND
        # ==================================

        if requested_status != "processing":
            return Response(
                {
                    "error": (
                        "Razorpay refunds must be submitted "
                        "through the payment gateway."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        if not order.razorpay_payment_id:
            return Response(
                {"error": "Razorpay payment ID is missing."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            razorpay_client = get_razorpay_client()
        except ValueError as error:
            return Response(
                {"error": str(error)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        amount_in_paise = int(
            (requested_amount * Decimal("100")).quantize(
                Decimal("1"),
                rounding=ROUND_HALF_UP
            )
        )

        if amount_in_paise <= 0:
            return Response(
                {"error": "Invalid refund amount."},
                status=status.HTTP_400_BAD_REQUEST
            )

        refund.amount = requested_amount
        refund.status = "processing"
        refund.admin_note = admin_note

        refund.save(
            update_fields=[
                "amount",
                "status",
                "admin_note",
                "updated_at",
            ]
        )

    # Razorpay API call outside database transaction
    try:

        razorpay_refund = razorpay_client.payment.refund(
            order.razorpay_payment_id,
            {
                "amount": amount_in_paise,
                "speed": "normal",
                "notes": {
                    "order_id": str(order.id),
                    "refund_record_id": str(refund.id),
                    "admin_note": admin_note,
                },
            }
        )

        razorpay_status = razorpay_refund.get("status")

        with transaction.atomic():

            refund = Refund.objects.select_for_update().get(
                pk=pk
            )

            refund.refund_reference = razorpay_refund.get("id", "")

            if razorpay_status == "processed":
                refund.status = "completed"

            elif razorpay_status == "failed":
                refund.status = "failed"

            else:
                refund.status = "processing"

            refund.save(
                update_fields=[
                    "status",
                    "refund_reference",
                    "updated_at",
                ]
            )

            if refund.status == "completed":
                update_refunded_payment_status(order)

        return Response({
            "message": "Razorpay refund request submitted successfully.",
            "razorpay_status": razorpay_status,
            "refund": RefundSerializer(refund).data,
        })

    except Exception:

        Refund.objects.filter(pk=pk).update(
            status="processing"
        )

        return Response(
            {
                "error": (
                    "Refund status is uncertain. "
                    "Check Razorpay Dashboard before taking further action."
                )
            },
            status=status.HTTP_409_CONFLICT
        )


# ==========================================
# RAZORPAY - CREATE PAYMENT ORDER
# ==========================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def create_razorpay_order(request, pk):

    order = get_object_or_404(
        Order,
        pk=pk,
        user=request.user
    )

    if order.payment_method != "razorpay":
        return Response(
            {"error": "This order does not use Razorpay."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if order.order_status == "cancelled":
        return Response(
            {"error": "Cancelled orders cannot be paid."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if order.payment_status == "paid":
        return Response(
            {"error": "This order is already paid."},
            status=status.HTTP_400_BAD_REQUEST
        )

    amount_paise = int(
        (order.total_amount * Decimal("100")).quantize(
            Decimal("1"),
            rounding=ROUND_HALF_UP
        )
    )

    if amount_paise <= 0:
        return Response(
            {"error": "Invalid payment amount."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:

        client = get_razorpay_client()

        if order.razorpay_order_id:
            return Response({
                "razorpay_order_id": order.razorpay_order_id,
                "razorpay_key": settings.RAZORPAY_KEY_ID,
                "amount": amount_paise,
                "currency": "INR",
            })

        razorpay_order = client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": str(order.order_number),
            "notes": {
                "order_number": str(order.order_number),
                "customer_id": str(request.user.id),
            },
        })

        order.razorpay_order_id = razorpay_order["id"]

        order.save(
            update_fields=[
                "razorpay_order_id",
                "updated_at",
            ]
        )

        return Response({
            "razorpay_order_id": razorpay_order["id"],
            "razorpay_key": settings.RAZORPAY_KEY_ID,
            "amount": amount_paise,
            "currency": "INR",
        })

    except Exception:
        return Response(
            {"error": "Unable to create payment order."},
            status=status.HTTP_400_BAD_REQUEST
        )


# ==========================================
# RAZORPAY - VERIFY PAYMENT
# ==========================================

@api_view(["POST"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def verify_razorpay_payment(request, pk):

    order = get_object_or_404(
        Order,
        pk=pk,
        user=request.user
    )

    if order.payment_method != "razorpay":
        return Response(
            {"error": "Invalid payment method."},
            status=status.HTTP_400_BAD_REQUEST
        )

    razorpay_order_id = request.data.get(
        "razorpay_order_id"
    )

    razorpay_payment_id = request.data.get(
        "razorpay_payment_id"
    )

    razorpay_signature = request.data.get(
        "razorpay_signature"
    )

    if not all([
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
    ]):
        return Response(
            {"error": "Payment verification details are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if razorpay_order_id != order.razorpay_order_id:
        return Response(
            {"error": "Razorpay order ID mismatch."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:

        client = get_razorpay_client()

        client.utility.verify_payment_signature({
            "razorpay_order_id": razorpay_order_id,
            "razorpay_payment_id": razorpay_payment_id,
            "razorpay_signature": razorpay_signature,
        })

        payment = client.payment.fetch(
            razorpay_payment_id
        )

        expected_amount = int(
            (order.total_amount * Decimal("100")).quantize(
                Decimal("1"),
                rounding=ROUND_HALF_UP
            )
        )

        if payment.get("order_id") != order.razorpay_order_id:
            return Response(
                {"error": "Payment order mismatch."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if payment.get("amount") != expected_amount:
            return Response(
                {"error": "Payment amount mismatch."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if payment.get("currency") != "INR":
            return Response(
                {"error": "Invalid payment currency."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if payment.get("status") != "captured":
            return Response(
                {"error": "Payment is not captured."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():

            locked_order = Order.objects.select_for_update().get(
                pk=order.pk
            )

            if locked_order.payment_status in ["paid", "partially_refunded", "refunded"]:
                return Response({
                    "message": "Payment already verified.",
                    "order": OrderSerializer(locked_order).data,
                })

            if locked_order.order_status == "cancelled":
                locked_order.payment_status = "paid"
                locked_order.razorpay_payment_id = razorpay_payment_id
                locked_order.save(update_fields=["payment_status", "razorpay_payment_id", "updated_at"])
                create_refund_record(
                    locked_order,
                    "Payment captured after cancellation. Refund pending admin processing.",
                    source_key=f"order-cancel-{locked_order.pk}",
                )
                return Response({
                    "message": "Payment was captured after cancellation. A refund has been queued for admin processing.",
                    "refund_status": "pending",
                    "order": OrderSerializer(locked_order).data,
                }, status=status.HTTP_200_OK)

            success, unavailable = deduct_order_stock(
                locked_order
            )

            locked_order.payment_status = "paid"
            locked_order.razorpay_payment_id = razorpay_payment_id

            if success:

                record_coupon_usage(locked_order)

                locked_order.order_status = "confirmed"

                clear_ordered_cart_items(locked_order)

            else:

                locked_order.order_status = "cancelled"

                locked_order.cancellation_reason = (
                    f"Stock unavailable for {unavailable} "
                    "after payment capture."
                )

                create_refund_record(
                    locked_order,
                    "Payment captured but stock unavailable. "
                    "Refund requires processing."
                    , source_key=f"stock-unavailable-{locked_order.pk}"
                )

            locked_order.save(
                update_fields=[
                    "payment_status",
                    "razorpay_payment_id",
                    "order_status",
                    "cancellation_reason",
                    "updated_at",
                ]
            )

        if not success:
            return Response(
                {
                    "message": (
                        "Payment received, but stock is unavailable. "
                        "A refund request has been created."
                    ),
                    "refund_status": "pending",
                },
                status=status.HTTP_409_CONFLICT
            )

        return Response({
            "message": "Payment verified successfully.",
            "order": OrderSerializer(locked_order).data,
        })

    except razorpay.errors.SignatureVerificationError:
        return Response(
            {"error": "Invalid payment signature."},
            status=status.HTTP_400_BAD_REQUEST
        )

    except Exception:
        return Response(
            {"error": "Payment verification failed."},
            status=status.HTTP_400_BAD_REQUEST
        )


# ==========================================
# RAZORPAY - WEBHOOK
# ==========================================

@csrf_exempt
@api_view(["POST"])
@permission_classes([AllowAny])
def razorpay_webhook(request):

    webhook_secret = getattr(
        settings,
        "RAZORPAY_WEBHOOK_SECRET",
        None
    )

    if not webhook_secret:
        return Response(
            {"error": "Webhook secret is not configured."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    webhook_signature = request.headers.get(
        "X-Razorpay-Signature"
    )

    event_id = request.headers.get(
        "X-Razorpay-Event-Id"
    )

    if not webhook_signature or not event_id:
        return Response(
            {"error": "Missing webhook headers."},
            status=status.HTTP_400_BAD_REQUEST
        )

    expected_signature = hmac.new(
        webhook_secret.encode("utf-8"),
        request.body,
        hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(
        expected_signature,
        webhook_signature
    ):
        return Response(
            {"error": "Invalid webhook signature."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        payload = json.loads(request.body)

    except json.JSONDecodeError:
        return Response(
            {"error": "Invalid JSON payload."},
            status=status.HTTP_400_BAD_REQUEST
        )

    event_type = payload.get("event")
    payload_data = payload.get("payload", {})

    payment_entity = (
        payload_data.get("payment", {})
        .get("entity", {})
    )

    refund_entity = (
        payload_data.get("refund", {})
        .get("entity", {})
    )

    supported_events = [
        "payment.captured",
        "payment.failed",
        "refund.created",
        "refund.processed",
        "refund.failed",
    ]

    if event_type not in supported_events:
        return Response({
            "message": "Event ignored."
        })

    try:

        with transaction.atomic():

            webhook_event, created = (
                RazorpayWebhookEvent.objects.get_or_create(
                    event_id=event_id,
                    defaults={
                        "event_type": event_type,
                        "payload": payload,
                    }
                )
            )

            webhook_event = (
                RazorpayWebhookEvent.objects
                .select_for_update()
                .get(pk=webhook_event.pk)
            )

            if webhook_event.processed:
                return Response({
                    "message": "Duplicate event ignored."
                })

            # ==================================
            # PAYMENT EVENTS
            # ==================================

            if event_type in [
                "payment.captured",
                "payment.failed",
            ]:

                razorpay_order_id = payment_entity.get("order_id")

                if not razorpay_order_id:
                    return Response(
                        {"error": "Payment order ID missing."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                order = Order.objects.select_for_update().filter(
                    razorpay_order_id=razorpay_order_id
                ).first()

                if not order:
                    return Response(
                        {"error": "Order not found."},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR
                    )

                if event_type == "payment.captured":

                    payment_id = payment_entity.get("id")

                    expected_amount = int(
                        (order.total_amount * Decimal("100")).quantize(
                            Decimal("1"),
                            rounding=ROUND_HALF_UP
                        )
                    )

                    if (
                        not payment_id
                        or payment_entity.get("amount") != expected_amount
                        or payment_entity.get("currency") != "INR"
                    ):
                        return Response(
                            {"error": "Payment details mismatch."},
                            status=status.HTTP_400_BAD_REQUEST
                        )

                    order.razorpay_payment_id = payment_id

                    if order.payment_status != "paid":

                        order.payment_status = "paid"

                        if order.order_status == "cancelled":

                            create_refund_record(
                                order,
                                "Payment captured for cancelled order.",
                                source_key=f"order-cancel-{order.pk}",
                            )

                        else:

                            success, unavailable = deduct_order_stock(order)

                            if success:

                                record_coupon_usage(order)

                                order.order_status = "confirmed"

                                clear_ordered_cart_items(order)

                            else:

                                order.order_status = "cancelled"

                                order.cancellation_reason = (
                                    f"Stock unavailable for {unavailable}."
                                )

                                create_refund_record(
                                    order,
                                    "Payment captured but stock unavailable.",
                                    source_key=f"stock-unavailable-{order.pk}",
                                )

                    else:
                        if order.order_status != "cancelled":
                            record_coupon_usage(order)

                    order.save(
                        update_fields=[
                            "payment_status",
                            "razorpay_payment_id",
                            "order_status",
                            "cancellation_reason",
                            "updated_at",
                        ]
                    )

                elif event_type == "payment.failed":

                    if order.payment_status != "paid":

                        order.payment_status = "failed"

                        order.save(
                            update_fields=[
                                "payment_status",
                                "updated_at",
                            ]
                        )

            # ==================================
            # REFUND EVENTS
            # ==================================

            elif event_type in [
                "refund.created",
                "refund.processed",
                "refund.failed",
            ]:

                refund_id = refund_entity.get("id")
                payment_id = refund_entity.get("payment_id")
                refund_amount = refund_entity.get("amount")

                if not all([
                    refund_id,
                    payment_id,
                    refund_amount is not None,
                ]):
                    return Response(
                        {"error": "Refund details missing."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                order = Order.objects.select_for_update().filter(
                    razorpay_payment_id=payment_id
                ).first()

                if not order:
                    return Response(
                        {"error": "Refund order not found."},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR
                    )

                refund_notes = refund_entity.get("notes") or {}
                refund_record_id = refund_notes.get("refund_record_id")
                refund_query = Refund.objects.select_for_update().filter(order=order)
                refund = None
                if refund_record_id:
                    refund = refund_query.filter(pk=refund_record_id).first()
                if not refund:
                    refund = refund_query.filter(refund_reference=refund_id).first()
                if not refund:
                    refund = refund_query.filter(gateway_reference=refund_id).first()
                if not refund:
                    refund = refund_query.filter(
                        amount=Decimal(refund_amount) / Decimal("100"),
                        status="processing",
                        refund_reference="",
                    ).first()

                if not refund:
                    return Response(
                        {"error": "Refund record not found."},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR
                    )

                expected_refund_amount = int(
                    (refund.amount * Decimal("100")).quantize(
                        Decimal("1"),
                        rounding=ROUND_HALF_UP
                    )
                )

                if refund_amount != expected_refund_amount:
                    return Response(
                        {"error": "Refund amount mismatch."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if (
                    refund.refund_reference
                    and refund.refund_reference != refund_id
                ):
                    return Response(
                        {"error": "Refund reference mismatch."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if refund.refund_method == "wallet":
                    refund.gateway_reference = refund_id
                else:
                    refund.refund_reference = refund_id

                if event_type == "refund.created":
                    refund.status = "processing"

                elif event_type == "refund.processed":

                    refund.status = "completed"

                elif event_type == "refund.failed":
                    refund.status = "failed"

                refund.save(
                    update_fields=[
                        "refund_reference",
                        "gateway_reference",
                        "status",
                        "updated_at",
                    ]
                )

                if event_type == "refund.processed":
                    update_refunded_payment_status(order)

            # ==================================
            # MARK WEBHOOK EVENT AS PROCESSED
            # ==================================

            webhook_event.event_type = event_type
            webhook_event.payload = payload
            webhook_event.processed = True
            webhook_event.processed_at = timezone.now()

            webhook_event.save(
                update_fields=[
                    "event_type",
                    "payload",
                    "processed",
                    "processed_at",
                ]
            )

        return Response({
            "message": "Webhook processed successfully."
        })

    except Exception:
        return Response(
            {"error": "Webhook processing failed."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


# ==========================================
# CUSTOMER - DOWNLOAD INVOICE PDF
# ==========================================

@api_view(["GET"])
@authentication_classes([
    CustomerJWTAuthentication,
    TokenAuthentication
])
@permission_classes([IsAuthenticated])
def download_invoice(request, pk):

    order = get_object_or_404(
        Order.objects.prefetch_related("items"),
        pk=pk
    )

    if (
        not request.user.is_staff
        and order.user_id != request.user.id
    ):
        return Response(
            {"error": "You cannot access this invoice."},
            status=status.HTTP_403_FORBIDDEN
        )

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=40,
        leftMargin=40,
        topMargin=40,
        bottomMargin=40,
    )

    styles = getSampleStyleSheet()

    elements = []

    elements.append(
        Paragraph("LOURA - INVOICE", styles["Title"])
    )

    elements.append(Spacer(1, 20))

    elements.append(
        Paragraph(
            f"Order Number: {order.order_number}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Order Date: {order.order_date.strftime('%d-%m-%Y')}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Customer: {order.delivery_name}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Phone: {order.delivery_phone}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Address: {order.delivery_address}, "
            f"{order.delivery_city}, {order.delivery_state}, "
            f"{order.delivery_pincode}",
            styles["Normal"]
        )
    )

    elements.append(Spacer(1, 20))

    table_data = [
        [
            "Product",
            "Quantity",
            "Price",
            "Subtotal",
        ]
    ]

    for item in order.items.all():

        table_data.append([
            item.product_name,
            str(item.quantity),
            f"Rs. {item.price}",
            f"Rs. {item.subtotal}",
        ])

    table = Table(
        table_data,
        colWidths=[230, 70, 90, 90]
    )

    table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#363129")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("PADDING", (0, 0), (-1, -1), 8),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ])
    )

    elements.append(table)
    elements.append(Spacer(1, 20))

    elements.append(
        Paragraph(
            f"Subtotal: Rs. {order.subtotal}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Shipping: Rs. {order.shipping_charge}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Tax: Rs. {order.tax_amount}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Discount: Rs. {order.discount_amount}",
            styles["Normal"]
        )
    )

    elements.append(Spacer(1, 10))

    elements.append(
        Paragraph(
            f"<b>Total Amount: Rs. {order.total_amount}</b>",
            styles["Heading2"]
        )
    )

    elements.append(Spacer(1, 15))

    elements.append(
        Paragraph(
            f"Payment Method: {order.payment_method.upper()}",
            styles["Normal"]
        )
    )

    elements.append(
        Paragraph(
            f"Payment Status: {order.payment_status.upper()}",
            styles["Normal"]
        )
    )

    document.build(elements)

    pdf = buffer.getvalue()
    buffer.close()

    response = HttpResponse(
        pdf,
        content_type="application/pdf"
    )

    response["Content-Disposition"] = (
        f'attachment; filename="LOURA_invoice_{order.id}.pdf"'
    )

    return response

