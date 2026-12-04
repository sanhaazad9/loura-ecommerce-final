from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        CUSTOMER = "CUSTOMER", "Customer"

    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=10,
        choices=Role.choices,
        default=Role.CUSTOMER,
    )

    phone = models.CharField(max_length=15, blank=True)

    profile_image = models.ImageField(
        upload_to="profile_images/",
        blank=True,
        null=True
    )
    is_blocked = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        if self.is_superuser or self.role == self.Role.ADMIN:
            self.role = self.Role.ADMIN
            self.is_staff = True
        else:
            self.role = self.Role.CUSTOMER
            self.is_staff = False
        update_fields = kwargs.get("update_fields")
        if update_fields is not None:
            kwargs["update_fields"] = set(update_fields) | {"role", "is_staff"}
        super().save(*args, **kwargs)


class Otp(models.Model):

    PURPOSE_CHOICES = [
        ("EMAIL_VERIFICATION", "Email Verification"),
        ("PASSWORD_RESET", "Password Reset"),
        ("EMAIL_CHANGE", "Email Change"),
    ]

    email = models.EmailField()

    otp_hash = models.CharField(max_length=128)

    purpose = models.CharField(
        max_length=30,
        choices=PURPOSE_CHOICES
    )

    expires_at = models.DateTimeField()

    is_verified = models.BooleanField(default=False)

    attempts = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.email} - {self.purpose}"
class PendingRegistration(models.Model):

    username = models.CharField(max_length=150)

    email = models.EmailField(unique=True)

    password_hash = models.CharField(max_length=128)

    phone = models.CharField(max_length=15, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.email


class Address(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="addresses")
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20)
    address_line1 = models.CharField(max_length=255)
    address_line2 = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20)
    country = models.CharField(max_length=100, default="India")
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_default", "-created_at"]

    def __str__(self):
        return f"{self.full_name} - {self.city}"
class RefreshToken(models.Model):

        user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="refresh_tokens"
    )
        

        token = models.CharField(max_length=255, unique=True)

        expires_at = models.DateTimeField(null=True, blank=True)

        is_revoked = models.BooleanField(default=False)

        created_at = models.DateTimeField(auto_now_add=True)


        def __str__(self):
            
            return f"Refresh token for {self.user.email}"
