from rest_framework import serializers
from products.models import CartItem
from decimal import Decimal
from .models import Order, OrderItem
from .models import Order, OrderItem, ReturnRequest, Refund, CancellationRequest



class CheckoutItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_price = serializers.DecimalField(
        source="product.price",
        max_digits=10,
        decimal_places=2,
        read_only=True
    )
    discount_percentage = serializers.IntegerField(
        source="product.discount_percentage",
        read_only=True
    )
    image = serializers.SerializerMethodField()
    subtotal = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            "id",
            "product",
            "product_name",
            "product_price",
            "discount_percentage",
            "quantity",
            "image",
            "subtotal",
        ]

    def get_image(self, obj):
        primary_image = obj.product.images.filter(is_primary=True).first()

        if primary_image:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(primary_image.image.url)

            return primary_image.image.url

        return None

    def get_subtotal(self, obj):
        price = obj.product.price
        discount = obj.product.discount_percentage

        discounted_price = price * (
            Decimal(100 - discount) / Decimal(100)
        )

        return discounted_price * obj.quantity


class CheckoutSummarySerializer(serializers.Serializer):
    items = CheckoutItemSerializer(many=True)
    subtotal = serializers.DecimalField(
        max_digits=10,
        decimal_places=2
    )
    shipping_charge = serializers.DecimalField(
        max_digits=10,
        decimal_places=2
    )
    total_amount = serializers.DecimalField(
        max_digits=10,
        decimal_places=2
    )
    


# =========================
# ORDER ITEM SERIALIZER
# =========================

class OrderItemSerializer(serializers.ModelSerializer):

    remaining_quantity = serializers.SerializerMethodField()

    def get_remaining_quantity(self, obj):
        return max(0, obj.quantity - obj.cancelled_quantity - obj.returned_quantity)

    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "product_name",
            "product_image",
            "quantity",
            "cancelled_quantity",
            "returned_quantity",
            "remaining_quantity",
            "price",
            "subtotal",
        ]


# =========================
# ORDER SERIALIZER
# =========================

class OrderSerializer(serializers.ModelSerializer):

    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "order_date",
            "order_status",
            "cancellation_reason",
            "payment_method",
            "payment_status",
            "subtotal",
            "shipping_charge",
            "tax_amount",
            "discount_amount",
            "total_amount",
            "delivery_name",
            "delivery_phone",
            "delivery_address",
            "delivery_city",
            "delivery_state",
            "delivery_pincode",
            "items",
        ]
        # =========================
# RETURN REQUEST SERIALIZER
# =========================

class ReturnRequestSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_status = serializers.CharField(source="order.order_status", read_only=True)
    payment_status = serializers.CharField(source="order.payment_status", read_only=True)
    total_amount = serializers.DecimalField(source="order.total_amount", max_digits=10, decimal_places=2, read_only=True)
    customer_name = serializers.CharField(source="user.username", read_only=True)
    customer_phone = serializers.CharField(source="order.delivery_phone", read_only=True)
    items = serializers.SerializerMethodField()

    def get_items(self, obj):
        if obj.order_item_id:
            data = OrderItemSerializer(obj.order_item).data
            data["quantity"] = obj.quantity
            return [data]
        return OrderItemSerializer(obj.order.items.all(), many=True).data

    class Meta:
        model = ReturnRequest
        fields = [
            "id",
            "order",
            "order_item",
            "quantity",
            "order_number",
            "order_status",
            "payment_status",
            "total_amount",
            "customer_name",
            "customer_phone",
            "items",
            "reason",
            "status",
            "admin_note",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "order_item",
            "quantity",
            "status",
            "admin_note",
            "created_at",
            "updated_at",
        ]
        # =========================
# REFUND SERIALIZER
# =========================

class CancellationRequestSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_status = serializers.CharField(source="order.order_status", read_only=True)
    payment_status = serializers.CharField(source="order.payment_status", read_only=True)
    total_amount = serializers.DecimalField(source="order.total_amount", max_digits=10, decimal_places=2, read_only=True)
    customer_name = serializers.CharField(source="user.username", read_only=True)
    customer_phone = serializers.CharField(source="order.delivery_phone", read_only=True)
    items = serializers.SerializerMethodField()

    def get_items(self, obj):
        data = OrderItemSerializer(obj.order_item).data
        data["quantity"] = obj.quantity
        return [data]

    class Meta:
        model = CancellationRequest
        fields = [
            "id", "order", "order_number", "order_status", "payment_status",
            "total_amount", "customer_name", "customer_phone", "items",
            "quantity", "reason", "created_at",
        ]


class RefundSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(source="order.order_number", read_only=True)
    payment_method = serializers.SerializerMethodField()
    payment_status = serializers.CharField(source="order.payment_status", read_only=True)
    total_amount = serializers.DecimalField(source="order.total_amount", max_digits=10, decimal_places=2, read_only=True)
    customer_name = serializers.CharField(source="user.username", read_only=True)
    customer_phone = serializers.CharField(source="order.delivery_phone", read_only=True)
    items = serializers.SerializerMethodField()

    def get_payment_method(self, obj):
        return obj.refund_method or obj.order.payment_method

    def get_items(self, obj):
        item = None
        quantity = None
        if obj.return_request_id and obj.return_request.order_item_id:
            item = obj.return_request.order_item
            quantity = obj.return_request.quantity
        elif obj.cancellation_request_id:
            item = obj.cancellation_request.order_item
            quantity = obj.cancellation_request.quantity
        if item:
            data = OrderItemSerializer(item).data
            data["quantity"] = quantity
            return [data]
        return OrderItemSerializer(obj.order.items.all(), many=True).data

    class Meta:
        model = Refund

        fields = [
            "id",
            "order",
            "return_request",
            "cancellation_request",
            "source_key",
            "order_number",
            "payment_method",
            "payment_status",
            "total_amount",
            "customer_name",
            "customer_phone",
            "items",
            "amount",
            "status",
            "refund_reference",
            "admin_note",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "order",
            "amount",
            "status",
            "refund_reference",
            "created_at",
            "updated_at",
        ]
