from django.contrib import admin
from .models import Order, OrderItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = (
        "product",
        "product_name",
        "quantity",
        "price",
        "subtotal",
    )


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "user",
        "order_status",
        "payment_method",
        "payment_status",
        "total_amount",
        "order_date",
    )

    list_filter = (
        "order_status",
        "payment_method",
        "payment_status",
    )

    search_fields = (
        "order_number",
        "user__email",
        "user__username",
    )

    ordering = ("-order_date",)
    inlines = [OrderItemInline]


admin.site.register(OrderItem)