from django.urls import path
from . import views

urlpatterns = [

    # ==================================
    # USER - CHECKOUT
    # ==================================

    path(
        "checkout-summary/",
        views.checkout_summary,
        name="checkout-summary"
    ),

    path(
        "place-order/",
        views.place_order,
        name="place-order"
    ),

    # ==================================
    # USER - ORDERS
    # ==================================

    path(
        "my-orders/",
        views.my_orders,
        name="my-orders"
    ),

    path(
        "order-details/<int:pk>/",
        views.order_details,
        name="order-details"
    ),

    path(
        "cancel-order/<int:pk>/",
        views.cancel_order,
        name="cancel-order"
    ),

    # ==================================
    # USER - RETURNS
    # ==================================

    path(
        "return-order/<int:pk>/",
        views.return_order,
        name="return-order"
    ),

    path(
        "my-return-requests/",
        views.my_return_requests,
        name="my-return-requests"
    ),

    # ==================================
    # USER - REFUNDS
    # ==================================

    path(
        "my-refunds/",
        views.my_refunds,
        name="my-refunds"
    ),

    path(
        "my-wallet/",
        views.my_wallet,
        name="my-wallet"
    ),

    # ==================================
    # ADMIN - ORDERS
    # ==================================

    path(
        "admin/orders/",
        views.admin_orders,
        name="admin-orders"
    ),

    path(
        "admin/orders/stats/",
        views.admin_order_stats,
        name="admin-order-stats"
    ),

    path(
        "admin/orders/<int:pk>/status/",
        views.update_order_status,
        name="update-order-status"
    ),

    # ==================================
    # ADMIN - RETURN REQUESTS
    # ==================================

    path(
        "admin/return-requests/",
        views.admin_return_requests,
        name="admin-return-requests"
    ),

    path(
        "admin/cancellation-requests/",
        views.admin_cancellation_requests,
        name="admin-cancellation-requests"
    ),

    path(
        "admin/return-requests/<int:pk>/",
        views.manage_return_request,
        name="manage-return-request"
    ),

    # ==================================
    # ADMIN - REFUNDS
    # ==================================

    path(
        "admin/refunds/",
        views.admin_refunds,
        name="admin-refunds"
    ),

    path(
        "admin/refunds/<int:pk>/",
        views.manage_refund,
        name="manage-refund"
    ),

    # ==================================
    # RAZORPAY
    # ==================================

    path(
        "create-razorpay-order/<int:pk>/",
        views.create_razorpay_order,
        name="create-razorpay-order"
    ),

    path(
        "verify-razorpay-payment/<int:pk>/",
        views.verify_razorpay_payment,
        name="verify-razorpay-payment"
    ),

    path(
        "razorpay-webhook/",
        views.razorpay_webhook,
        name="razorpay-webhook"
    ),

    # ==================================
    # INVOICE
    # ==================================

    path(
        "invoice/<int:pk>/",
        views.download_invoice,
        name="download-invoice"
    ),
]
