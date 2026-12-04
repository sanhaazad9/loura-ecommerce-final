from rest_framework import serializers
from .models import Offer


class OfferSerializer(serializers.ModelSerializer):

    is_valid = serializers.ReadOnlyField()

    class Meta:
        model = Offer

        fields = [
            "id",
            "name",
            "description",
            "offer_type",
            "product",
            "category",
            "collection",
            "discount_type",
            "discount_value",
            "maximum_discount",
            "start_date",
            "expiry_date",
            "is_active",
            "is_valid",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "is_valid",
            "created_at",
            "updated_at",
        ]

    def validate(self, data):

        offer_type = data.get(
            "offer_type",
            getattr(self.instance, "offer_type", None)
        )

        product = data.get(
            "product",
            getattr(self.instance, "product", None)
        )

        category = data.get(
            "category",
            getattr(self.instance, "category", None)
        )

        collection = data.get(
            "collection",
            getattr(self.instance, "collection", None)
        )

        discount_type = data.get(
            "discount_type",
            getattr(self.instance, "discount_type", None)
        )

        discount_value = data.get(
            "discount_value",
            getattr(self.instance, "discount_value", None)
        )

        start_date = data.get(
            "start_date",
            getattr(self.instance, "start_date", None)
        )

        expiry_date = data.get(
            "expiry_date",
            getattr(self.instance, "expiry_date", None)
        )

        maximum_discount = data.get(
            "maximum_discount",
            getattr(self.instance, "maximum_discount", None)
        )

        if offer_type == "product" and not product:
            raise serializers.ValidationError(
                {"product": "Select a product for this offer."}
            )

        if offer_type == "category" and not category:
            raise serializers.ValidationError(
                {"category": "Select a category for this offer."}
            )

        if offer_type == "collection" and not collection:
            raise serializers.ValidationError(
                {"collection": "Select a collection for this offer."}
            )

        if offer_type == "product" and (category or collection):
            raise serializers.ValidationError(
                "Product offers can only target a product."
            )

        if offer_type == "category" and (product or collection):
            raise serializers.ValidationError(
                "Category offers can only target a category."
            )

        if offer_type == "collection" and (product or category):
            raise serializers.ValidationError(
                "Collection offers can only target a collection."
            )

        if discount_value is not None and discount_value <= 0:
            raise serializers.ValidationError(
                {"discount_value": "Discount must be greater than zero."}
            )

        if discount_type == "percentage" and discount_value is not None:
            if discount_value > 100:
                raise serializers.ValidationError(
                    {"discount_value": "Percentage cannot exceed 100."}
                )

        if start_date and expiry_date:
            if expiry_date <= start_date:
                raise serializers.ValidationError(
                    {"expiry_date": "Expiry date must be after start date."}
                )

        if maximum_discount is not None and maximum_discount <= 0:
            raise serializers.ValidationError(
                {"maximum_discount": "Maximum discount must be positive."}
            )

        return data
