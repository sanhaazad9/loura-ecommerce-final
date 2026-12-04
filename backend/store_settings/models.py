from django.db import models

# Create your models here.
from django.db import models


class StoreSetting(models.Model):

    store_name = models.CharField(
        max_length=200,
        default="Loura"
    )

    logo = models.ImageField(
        upload_to="store/logo/",
        blank=True,
        null=True
    )

    contact_email = models.EmailField(
        blank=True
    )

    contact_phone = models.CharField(
        max_length=20,
        blank=True
    )

    address = models.TextField(
        blank=True
    )

    instagram_url = models.URLField(
        blank=True
    )

    facebook_url = models.URLField(
        blank=True
    )

    whatsapp_number = models.CharField(
        max_length=20,
        blank=True
    )

    shipping_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    free_shipping_minimum = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    def __str__(self):
        return self.store_name