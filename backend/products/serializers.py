
from rest_framework import serializers
from decimal import Decimal, ROUND_HALF_UP
from django.utils import timezone
from django.db.models import Q

from offers.models import Offer

from .models import (
    Category,
    Product,
    ProductImage,
    Collection,
    Wishlist,
    Cart,
    CartItem
)


# ==========================================
# PRODUCT FINAL PRICE HELPER
# ==========================================

def get_product_pricing(product):

    original_price = product.price

    # EXISTING PRODUCT DISCOUNT
    product_discount = (
        original_price
        * Decimal(product.discount_percentage)
        / Decimal("100")
    )

    product_price = original_price - product_discount

    # ACTIVE PRODUCT / CATEGORY / COLLECTION OFFERS
    now = timezone.now()

    offers = Offer.objects.filter(
        is_active=True,
        start_date__lte=now,
        expiry_date__gte=now
    ).filter(
        Q(product=product)
        | Q(category=product.category)
        | Q(
            collection__products=product,
            collection__is_active=True,
            collection__is_deleted=False,
        )
    )

    best_offer_price = original_price
    best_offer = None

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
            best_offer = offer

    # SELECT BEST DISCOUNT
    if best_offer_price < product_price:
        final_price = best_offer_price
        applied_offer = best_offer
    else:
        final_price = product_price
        applied_offer = None

    final_price = final_price.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )

    return {
        "original_price": original_price,
        "final_price": final_price,
        "applied_offer": applied_offer,
    }


# ==========================================
# CATEGORY SERIALIZER
# ==========================================

class CategorySerializer(serializers.ModelSerializer):

    class Meta:
        model = Category

        fields = [
            "id",
            "name",
            "description",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Category name cannot be empty."
            )

        existing = Category.objects.filter(
            name__iexact=value,
            is_deleted=False
        )

        if self.instance:
            existing = existing.exclude(
                pk=self.instance.pk
            )

        if existing.exists():
            raise serializers.ValidationError(
                "Category already exists."
            )

        return value


# ==========================================
# COLLECTION SERIALIZER
# ==========================================

class CollectionSerializer(serializers.ModelSerializer):

    class Meta:
        model = Collection

        fields = [
            "id",
            "name",
            "description",
            "is_active",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Collection name cannot be empty."
            )

        existing = Collection.objects.filter(
            name__iexact=value,
            is_deleted=False
        )

        if self.instance:
            existing = existing.exclude(
                pk=self.instance.pk
            )

        if existing.exists():
            raise serializers.ValidationError(
                "Collection already exists."
            )

        return value


# ==========================================
# PRODUCT IMAGE SERIALIZER
# ==========================================

class ProductImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = ProductImage

        fields = [
            "id",
            "image",
            "is_primary",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "created_at",
        ]


# ==========================================
# PRODUCT SERIALIZER
# ==========================================

class ProductSerializer(serializers.ModelSerializer):

    is_available = serializers.SerializerMethodField()

    discount_price = serializers.SerializerMethodField()

    applied_offer = serializers.SerializerMethodField()

    final_discount_percentage = serializers.SerializerMethodField()

    category_name = serializers.CharField(
        source="category.name",
        read_only=True
    )

    images = ProductImageSerializer(
        many=True,
        read_only=True
    )

    collections = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Collection.objects.filter(
            is_active=True,
            is_deleted=False
        ),
        required=False
    )

    class Meta:
        model = Product

        fields = [
            "id",
            "category",
            "category_name",
            "collections",
            "name",
            "description",
            "highlights",
            "price",
            "discount_percentage",
            "discount_price",
            "applied_offer",
            "final_discount_percentage",
            "stock",
            "is_available",
            "is_published",
            "is_deleted",
            "images",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_deleted",
            "created_at",
            "updated_at",
        ]

    # REUSE PRICING CALCULATION
    def get_pricing(self, obj):

        if not hasattr(obj, "_pricing_cache"):

            obj._pricing_cache = get_product_pricing(obj)

        return obj._pricing_cache

    # NAME VALIDATION
    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Product name cannot be empty."
            )

        return value

    # DESCRIPTION VALIDATION
    def validate_description(self, value):

        if not value.strip():
            raise serializers.ValidationError(
                "Product description cannot be empty."
            )

        return value

    # CATEGORY VALIDATION
    def validate_category(self, value):

        if value.is_deleted:
            raise serializers.ValidationError(
                "This category is not available."
            )

        return value

    # PRICE VALIDATION
    def validate_price(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                "Price must be greater than zero."
            )

        return value

    # DISCOUNT VALIDATION
    def validate_discount_percentage(self, value):

        if value > 100:
            raise serializers.ValidationError(
                "Discount cannot be greater than 100 percent."
            )

        return value

    # STOCK VALIDATION
    def validate_stock(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Stock cannot be negative."
            )

        return value

    # FINAL DISCOUNTED PRICE
    def get_discount_price(self, obj):

        return self.get_pricing(obj)["final_price"]

    # APPLIED OFFER DETAILS
    def get_applied_offer(self, obj):

        offer = self.get_pricing(obj)["applied_offer"]

        if not offer:
            return None

        return {
            "id": offer.id,
            "name": offer.name,
            "offer_type": offer.offer_type,
            "discount_type": offer.discount_type,
            "discount_value": offer.discount_value,
        }

    # FINAL DISCOUNT PERCENTAGE
    def get_final_discount_percentage(self, obj):

        pricing = self.get_pricing(obj)

        if not pricing["original_price"]:
            return 0

        discount = (
            (
                pricing["original_price"]
                - pricing["final_price"]
            )
            / pricing["original_price"]
        ) * Decimal("100")

        return int(
            discount.quantize(
                Decimal("1"),
                rounding=ROUND_HALF_UP
            )
        )

    # PRODUCT AVAILABILITY
    def get_is_available(self, obj):

        return (
            not obj.is_deleted
            and obj.is_published
            and not obj.category.is_deleted
            and obj.stock > 0
        )


# ==========================================
# WISHLIST SERIALIZER
# ==========================================

class WishlistSerializer(serializers.ModelSerializer):

    product_details = ProductSerializer(
        source="product",
        read_only=True
    )

    class Meta:
        model = Wishlist

        fields = [
            "id",
            "product",
            "product_details",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "created_at",
        ]


# ==========================================
# CART ITEM SERIALIZER
# ==========================================

class CartItemSerializer(serializers.ModelSerializer):

    product = ProductSerializer(
        read_only=True
    )

    item_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem

        fields = [
            "id",
            "product",
            "quantity",
            "item_total",
            "created_at",
        ]

    def get_item_total(self, obj):

        pricing = get_product_pricing(obj.product)

        return (
            pricing["final_price"] * obj.quantity
        ).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )


# ==========================================
# CART SERIALIZER
# ==========================================

class CartSerializer(serializers.ModelSerializer):

    items = CartItemSerializer(
        many=True,
        read_only=True
    )

    total_price = serializers.SerializerMethodField()

    class Meta:
        model = Cart

        fields = [
            "id",
            "items",
            "total_price",
            "created_at",
            "updated_at",
        ]

    def get_total_price(self, obj):

        total = Decimal("0.00")

        for item in obj.items.select_related(
            "product",
            "product__category"
        ).all():

            pricing = get_product_pricing(item.product)

            item_total = (
                pricing["final_price"] * item.quantity
            )

            total += item_total

        return total.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )
