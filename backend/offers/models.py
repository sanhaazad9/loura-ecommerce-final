from django.db import models

# Create your models here.
from django.db import models
from django.utils import timezone


# ==================================
# OFFER MODEL
# ==================================

class Offer(models.Model):

    OFFER_TYPES = [
        ("product", "Product Offer"),
        ("category", "Category Offer"),
        ("collection", "Collection Offer"),
    ]

    DISCOUNT_TYPES = [
        ("percentage", "Percentage"),
        ("fixed", "Fixed Amount"),
    ]

    name = models.CharField(max_length=150)

    description = models.TextField(blank=True)

    offer_type = models.CharField(
        max_length=20,
        choices=OFFER_TYPES
    )

    product = models.ForeignKey(
        "products.Product",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="offers"
    )

    category = models.ForeignKey(
        "products.Category",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="offers"
    )

    collection = models.ForeignKey(
        "products.Collection",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="offers"
    )

    discount_type = models.CharField(
        max_length=20,
        choices=DISCOUNT_TYPES
    )

    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    maximum_discount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )

    start_date = models.DateTimeField()

    expiry_date = models.DateTimeField()

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name

    @property
    def is_valid(self):
        now = timezone.now()

        return (
            self.is_active
            and self.start_date <= now <= self.expiry_date
        )
