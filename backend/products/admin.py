from django.contrib import admin

# Register your models here.
from django.contrib import admin
from .models import Category, Product, ProductImage


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "is_deleted",
        "created_at",
    )

    search_fields = ("name",)
    list_filter = ("is_deleted",)


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "category",
        "price",
        "discount_percentage",
        "stock",
        "is_published",
        "is_deleted",
    )

    search_fields = ("name",)
    list_filter = (
        "category",
        "is_published",
        "is_deleted",
    )

    inlines = [ProductImageInline]
    fieldsets = (
        (None, {"fields": ("category", "collections", "name", "description", "highlights")}),
        ("Pricing and availability", {"fields": ("price", "discount_percentage", "stock", "is_published", "is_deleted")}),
    )


@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "product",
        "is_primary",
        "created_at",
    )
