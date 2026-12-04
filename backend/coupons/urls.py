from django.urls import path
from . import views

urlpatterns = [

    # ADMIN - COUPONS
    path(
        "admin/",
        views.admin_coupons,
        name="admin-coupons"
    ),

    path(
        "admin/<int:pk>/",
        views.admin_coupon_detail,
        name="admin-coupon-detail"
    ),

    path(
        "admin/<int:pk>/toggle/",
        views.toggle_coupon_status,
        name="toggle-coupon-status"
    ),

    # USER - COUPONS
    path(
        "available/",
        views.available_coupons,
        name="available-coupons"
    ),

    path(
        "validate/",
        views.validate_coupon,
        name="validate-coupon"
    ),

    path(
        "apply/",
        views.apply_coupon,
        name="apply-coupon"
    ),

    path(
        "remove/",
        views.remove_coupon,
        name="remove-coupon"
    ),
]