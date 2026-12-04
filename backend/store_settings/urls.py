from django.urls import path
from . import views

urlpatterns = [

    path(
        "admin/",
        views.admin_store_settings,
        name="admin-store-settings"
    ),

    path(
        "public/",
        views.public_store_settings,
        name="public-store-settings"
    ),
]