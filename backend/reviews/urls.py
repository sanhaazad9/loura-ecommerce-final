from django.urls import path
from . import views

urlpatterns = [

    # USER
    path("create/", views.create_review, name="create-review"),
    path("my-reviews/", views.my_reviews, name="my-reviews"),

    # ADMIN
    path("admin/", views.admin_reviews, name="admin-reviews"),
    path(
        "admin/<int:pk>/status/",
        views.update_review_status,
        name="update-review-status"
    ),
    path(
        "admin/<int:pk>/delete/",
        views.delete_review,
        name="delete-review"
    ),

    # PUBLIC
    path(
        "product/<int:product_id>/",
        views.product_reviews,
        name="product-reviews"
    ),
]