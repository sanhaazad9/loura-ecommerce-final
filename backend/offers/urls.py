from django.urls import path
from . import views

urlpatterns = [

    # ADMIN OFFERS
    path(
        "admin/",
        views.admin_offers,
        name="admin-offers"
    ),

    path(
        "admin/<int:pk>/",
        views.admin_offer_detail,
        name="admin-offer-detail"
    ),

    path(
        "admin/<int:pk>/toggle/",
        views.toggle_offer_status,
        name="toggle-offer-status"
    ),

    # CUSTOMER OFFERS
    path(
        "active/",
        views.active_offers,
        name="active-offers"
    ),
]