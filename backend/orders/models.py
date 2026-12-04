from django.db import models
from django.conf import settings
import uuid



# ==========================================
# ORDER MODEL
# ==========================================

class Order(models.Model):

    ORDER_STATUS_CHOICES = [
        ("pending", "Pending"),
        ("confirmed", "Confirmed"),
        ("shipped", "Shipped"),
        ("out_for_delivery", "Out for Delivery"),
        ("delivered", "Delivered"),
        ("cancelled", "Cancelled"),
    ]

    PAYMENT_METHOD_CHOICES = [
        ("cod", "Cash on Delivery"),
        ("razorpay", "Razorpay"),
         ("wallet", "Wallet")
    ]

    PAYMENT_STATUS_CHOICES = [
        ("pending", "Pending"),
        ("paid", "Paid"),
        ("failed", "Failed"),
        ("refunded", "Refunded"),
        ("partially_refunded", "Partially Refunded"),
    ]

    order_number = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="orders"
    )

    order_date = models.DateTimeField(auto_now_add=True)

    order_status = models.CharField(
        max_length=30,
        choices=ORDER_STATUS_CHOICES,
        default="pending"
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_METHOD_CHOICES
    )

    payment_status = models.CharField(
        max_length=20,
        choices=PAYMENT_STATUS_CHOICES,
        default="pending"
    )

    razorpay_order_id = models.CharField(
        max_length=255,
        blank=True,
        null=True,
        unique=True
    )
    razorpay_payment_id = models.CharField(
    max_length=255,
    blank=True,
    null=True
)

    subtotal = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    shipping_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    tax_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    total_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    # COUPON
    coupon = models.ForeignKey(
        "coupons.Coupon",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders"
    )

    coupon_code = models.CharField(
        max_length=50,
        blank=True
    )

    direct_purchase = models.BooleanField(default=False)

    # DELIVERY ADDRESS SNAPSHOT
    delivery_name = models.CharField(max_length=150)

    delivery_phone = models.CharField(max_length=15)

    delivery_address = models.TextField()

    delivery_city = models.CharField(max_length=100)

    delivery_state = models.CharField(max_length=100)

    delivery_pincode = models.CharField(max_length=10)

    cancellation_reason = models.TextField(
        blank=True,
        null=True
    )

    # INVENTORY TRACKING
    stock_deducted = models.BooleanField(default=False)

    stock_restored = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-order_date"]

    def __str__(self):
        return f"Order {self.order_number}"


# ==========================================
# ORDER ITEM MODEL
# ==========================================

class OrderItem(models.Model):

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items"
    )

    product = models.ForeignKey(
        "products.Product",
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )

    product_name = models.CharField(
        max_length=255
    )

    product_image = models.CharField(
        max_length=500,
        blank=True
    )

    quantity = models.PositiveIntegerField()

    cancelled_quantity = models.PositiveIntegerField(default=0)

    returned_quantity = models.PositiveIntegerField(default=0)

    stock_restored_quantity = models.PositiveIntegerField(default=0)

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    subtotal = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    def __str__(self):
        return f"{self.product_name} x {self.quantity}"


# ==========================================
# RETURN REQUEST MODEL
# ==========================================

class ReturnRequest(models.Model):

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("completed", "Completed"),
    ]

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="return_requests"
    )

    order_item = models.ForeignKey(
        OrderItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="return_requests"
    )

    quantity = models.PositiveIntegerField(default=1)

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="return_requests"
    )

    reason = models.TextField()

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="pending"
    )

    admin_note = models.TextField(
        blank=True,
        null=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Return - Order {self.order.id}"


# ==========================================
# ORDER ITEM CANCELLATION RECORD
# ==========================================

class CancellationRequest(models.Model):

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="cancellation_requests"
    )

    order_item = models.ForeignKey(
        OrderItem,
        on_delete=models.CASCADE,
        related_name="cancellation_requests"
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="order_item_cancellations"
    )

    quantity = models.PositiveIntegerField()
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Cancellation - Order {self.order.id} / {self.order_item.product_name}"


# ==========================================
# REFUND MODEL
# ==========================================

class Refund(models.Model):

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("processing", "Processing"),
        ("completed", "Completed"),
        ("failed", "Failed"),
    ]

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="refunds"
    )

    return_request = models.ForeignKey(
        ReturnRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="refund_records"
    )

    cancellation_request = models.ForeignKey(
        CancellationRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="refund_records"
    )

    source_key = models.CharField(
        max_length=120,
        null=True,
        blank=True,
        unique=True
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="refunds"
    )

    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="pending"
    )

    refund_reference = models.CharField(
        max_length=255,
        blank=True
    )

    refund_method = models.CharField(max_length=20, blank=True, default="")

    gateway_reference = models.CharField(max_length=255, blank=True, default="")

    admin_note = models.TextField(
        blank=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Refund - Order {self.order.id}"


class WalletTransaction(models.Model):
    TYPE_CHOICES = [
        ("credit", "Credit"),
        ("debit", "Debit"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="wallet_transactions",
    )

    order = models.OneToOneField(
        "Order",
        on_delete=models.SET_NULL,
        related_name="wallet_payment",
        null=True,
        blank=True,
    )

    refund = models.OneToOneField(
        Refund,
        on_delete=models.SET_NULL,
        related_name="wallet_transaction",
        null=True,
        blank=True,
    )

    transaction_type = models.CharField(
        max_length=10,
        choices=TYPE_CHOICES,
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.transaction_type.title()} ₹{self.amount} to wallet {self.user_id}"
    # ==========================================
# CHECKOUT ATTEMPT - DUPLICATE ORDER PROTECTION
# ==========================================

class CheckoutAttempt(models.Model):

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="checkout_attempts"
    )

    idempotency_key = models.CharField(
        max_length=100
    )

    order = models.ForeignKey(
        Order,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="checkout_attempts"
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "idempotency_key"],
                name="unique_user_checkout_key"
            )
        ]

    def __str__(self):
        return f"{self.user} - {self.idempotency_key}"


# ==========================================
# RAZORPAY WEBHOOK EVENT - DUPLICATE PROTECTION
# ==========================================

class RazorpayWebhookEvent(models.Model):

    event_id = models.CharField(
        max_length=255,
        unique=True
    )

    event_type = models.CharField(
        max_length=100
    )

    processed = models.BooleanField(
        default=False
    )

    payload = models.JSONField(
        default=dict,
        blank=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    processed_at = models.DateTimeField(
        null=True,
        blank=True
    )

    def __str__(self):
        return f"{self.event_type} - {self.event_id}"
