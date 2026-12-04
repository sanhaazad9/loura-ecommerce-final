from rest_framework import serializers
from .models import StoreSetting


class StoreSettingSerializer(serializers.ModelSerializer):

    class Meta:
        model = StoreSetting

        fields = [
            "id",
            "store_name",
            "logo",
            "contact_email",
            "contact_phone",
            "address",
            "instagram_url",
            "facebook_url",
            "whatsapp_number",
            "shipping_charge",
            "free_shipping_minimum",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "updated_at",
        ]

    def validate_store_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Store name cannot be empty."
            )

        return value

    def validate_shipping_charge(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Shipping charge cannot be negative."
            )

        return value

    def validate_free_shipping_minimum(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Free shipping minimum cannot be negative."
            )

        return value