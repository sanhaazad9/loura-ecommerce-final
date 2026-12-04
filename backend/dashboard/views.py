
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Sum, Count, F, OuterRef, Subquery, Value, ExpressionWrapper, DecimalField
from django.db.models.functions import TruncMonth, Coalesce
from django.utils import timezone

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.admin_auth import AdminJWTAuthentication, IsAdminUser
from orders.models import Order, Refund
from products.models import Product


User = get_user_model()


# ==========================================
# ADMIN DASHBOARD
# ==========================================

@api_view(["GET"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_dashboard(request):

    # ======================================
    # TOTAL CUSTOMERS
    # ======================================

    total_customers = User.objects.filter(
        is_staff=False,
        is_superuser=False,
        role=User.Role.CUSTOMER
    ).count()

    # ======================================
    # TOTAL PRODUCTS
    # ======================================

    total_products = Product.objects.filter(
        is_deleted=False
    ).count()

    # ======================================
    # TOTAL ORDERS
    # ======================================

    total_orders = Order.objects.count()

    # ======================================
    # PENDING ORDERS
    # ======================================

    pending_orders = Order.objects.filter(
        order_status="pending"
    ).count()

    # ======================================
    # TOTAL PAID REVENUE
    # ======================================

    refund_total = Refund.objects.filter(
        order_id=OuterRef("pk"),
        status="completed",
    ).values("order_id").annotate(total=Sum("amount")).values("total")[:1]

    revenue_orders = Order.objects.filter(
        payment_status__in=["paid", "partially_refunded"]
    ).exclude(order_status="cancelled").annotate(
        refunded_amount=Coalesce(
            Subquery(refund_total, output_field=DecimalField(max_digits=10, decimal_places=2)),
            Value(Decimal("0.00"), output_field=DecimalField(max_digits=10, decimal_places=2)),
        ),
    ).annotate(
        net_revenue=ExpressionWrapper(
            F("total_amount") - F("refunded_amount"),
            output_field=DecimalField(max_digits=10, decimal_places=2),
        )
    )

    total_revenue = revenue_orders.aggregate(total=Sum("net_revenue"))["total"] or Decimal("0.00")

    # ======================================
    # RECENT ORDERS
    # ======================================

    recent_orders = Order.objects.select_related(
        "user"
    ).order_by(
        "-order_date"
    )[:5]

    recent_orders_data = []

    for order in recent_orders:

        recent_orders_data.append({
            "id": order.id,
            "order_number": str(order.order_number),
            "customer": order.user.username,
            "total_amount": order.total_amount,
            "order_status": order.order_status,
            "payment_status": order.payment_status,
            "order_date": order.order_date,
        })

    # ======================================
    # MONTHLY SALES - LAST 12 MONTHS
    # ======================================

    today = timezone.localdate()
    current_month_index = today.year * 12 + today.month - 1
    months = [
        date((current_month_index - offset) // 12, (current_month_index - offset) % 12 + 1, 1)
        for offset in range(11, -1, -1)
    ]
    start_date = months[0]

    monthly_sales = revenue_orders.filter(
        order_date__date__gte=start_date,
        order_date__date__lte=today,
    ).annotate(
        month=TruncMonth("order_date")
    ).values(
        "month"
    ).annotate(
        total_sales=Sum("net_revenue"),
        total_orders=Count("id")
    ).order_by(
        "month"
    )

    sales_by_month = {item["month"].strftime("%Y-%m"): item for item in monthly_sales}
    monthly_sales_data = []
    for month in months:
        item = sales_by_month.get(month.strftime("%Y-%m"), {})
        monthly_sales_data.append({
            "month": month.strftime("%b"),
            "month_label": month.strftime("%B %Y"),
            "total_sales": item.get("total_sales") or Decimal("0.00"),
            "total_orders": item.get("total_orders") or 0,
        })

    # ======================================
    # FINAL RESPONSE
    # ======================================

    return Response({

        "summary": {
            "total_customers": total_customers,
            "total_products": total_products,
            "total_orders": total_orders,
            "total_revenue": total_revenue,
            "pending_orders": pending_orders,
        },

        "recent_orders": recent_orders_data,

        "monthly_sales": monthly_sales_data,

    })
