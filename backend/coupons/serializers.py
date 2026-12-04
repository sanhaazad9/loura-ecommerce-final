from rest_framework import serializers
from .models import Coupon


class CouponSerializer(serializers.ModelSerializer):

    is_valid = serializers.ReadOnlyField()

    class Meta:
        model = Coupon
        fields = [
            "id",
            "code",
            "description",
            "discount_type",
            "discount_value",
            "minimum_order_amount",
            "maximum_discount",
            "usage_limit",
            "used_count",
            "per_user_limit",
            "start_date",
            "expiry_date",
            "is_active",
            "is_valid",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "used_count",
            "is_valid",
            "created_at",
            "updated_at",
        ]

    def validate_code(self, value):
        return value.strip().upper()

    def validate(self, data):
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

        minimum_order = data.get(
            "minimum_order_amount",
            getattr(self.instance, "minimum_order_amount", 0)
        )

        maximum_discount = data.get(
            "maximum_discount",
            getattr(self.instance, "maximum_discount", None)
        )

        usage_limit = data.get(
            "usage_limit",
            getattr(self.instance, "usage_limit", None)
        )

        per_user_limit = data.get(
            "per_user_limit",
            getattr(self.instance, "per_user_limit", 1)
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

        if minimum_order is not None and minimum_order < 0:
            raise serializers.ValidationError(
                {"minimum_order_amount": "Amount cannot be negative."}
            )

        if maximum_discount is not None and maximum_discount <= 0:
            raise serializers.ValidationError(
                {"maximum_discount": "Maximum discount must be positive."}
            )

        if usage_limit is not None and usage_limit <= 0:
            raise serializers.ValidationError(
                {"usage_limit": "Usage limit must be positive."}
            )

        if per_user_limit is not None and per_user_limit <= 0:
            raise serializers.ValidationError(
                {"per_user_limit": "Per-user limit must be positive."}
            )

        return data