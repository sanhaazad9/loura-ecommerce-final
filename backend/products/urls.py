from django.urls import path
from . import views


urlpatterns = [

    # ==========================================
    # CATEGORY
    # ==========================================

    path(
        "categories/",
        views.category_list_create,
        name="category-list-create"
    ),

    path(
        "categories/<int:pk>/",
        views.category_detail,
        name="category-detail"
    ),

    # ==========================================
    # PUBLIC CATEGORY
    # ==========================================

    path(
        "public/categories/",
        views.public_category_list,
        name="public-category-list"
    ),

    # ==========================================
    # CUSTOMER PRODUCTS
    # ==========================================

    path(
        "products/",
        views.product_list,
        name="product-list"
    ),

    path(
        "products/<int:pk>/",
        views.product_detail,
        name="product-detail"
    ),

    # ==========================================
    # ADMIN PRODUCTS
    # ==========================================

    path(
        "admin/products/",
        views.admin_product_list_create,
        name="admin-product-list-create"
    ),

    path(
        "admin/products/<int:pk>/",
        views.admin_product_detail,
        name="admin-product-detail"
    ),

    # ==========================================
    # PRODUCT IMAGE UPLOAD
    # ==========================================

    path(
        "admin/products/<int:pk>/images/",
        views.admin_product_image_upload,
        name="admin-product-image-upload"
    ),

    # ==========================================
    # PRODUCT IMAGE DELETE
    # ==========================================

    path(
        "admin/products/<int:pk>/images/<int:image_id>/",
        views.admin_product_image_delete,
        name="admin-product-image-delete"
    ),

    # ==========================================
    # SET PRIMARY IMAGE
    # ==========================================

    path(
        "admin/products/<int:pk>/images/<int:image_id>/primary/",
        views.admin_product_set_primary_image,
        name="admin-product-set-primary-image"
    ),

    # ==========================================
    # ADMIN COLLECTIONS
    # ==========================================

    path(
        "admin/collections/",
        views.admin_collection_list_create,
        name="admin-collection-list-create"
    ),

    path(
        "admin/collections/<int:pk>/",
        views.admin_collection_detail,
        name="admin-collection-detail"
    ),

    # ==========================================
    # WISHLIST
    # ==========================================

    path(
        "wishlist/",
        views.wishlist_list_create,
        name="wishlist-list-create"
    ),

    path(
        "wishlist/<int:pk>/",
        views.wishlist_delete,
        name="wishlist-delete"
    ),

    path(
        "wishlist/check/<int:product_id>/",
        views.wishlist_check,
        name="wishlist-check"
    ),

    # ==========================================
    # CART
    # ==========================================

    path(
        "cart/add/",
        views.add_to_cart,
        name="add-to-cart"
    ),

    path(
        "cart/",
        views.view_cart,
        name="view-cart"
    ),

    path(
        "cart/update/<int:pk>/",
        views.update_cart_item,
        name="update-cart-item"
    ),

    path(
        "cart/remove/<int:pk>/",
        views.remove_cart_item,
        name="remove-cart-item"
    ),

    path(
        "cart/clear/",
        views.clear_cart,
        name="clear-cart"
    ),

]