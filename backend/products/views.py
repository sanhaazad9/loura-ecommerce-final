# ==========================================
# IMPORTS
# ==========================================

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes
)
from django.db.models import OuterRef, Subquery
from django.db.models.functions import Round
from django.utils import timezone
from offers.models import Offer
from django.db.models.functions import Least

from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny

from django.shortcuts import get_object_or_404
from django.db.models import (
    Case,
    DecimalField,
    ExpressionWrapper,
    F,
    IntegerField,
    Q,
    Value,
    When,
)

from decimal import Decimal, InvalidOperation

from PIL import Image, UnidentifiedImageError

from .models import (
    Category,
    Product,
    Collection,
    ProductImage,
    Wishlist,
    Cart,
    CartItem
)

from .serializers import (
    CategorySerializer,
    ProductSerializer,
    CollectionSerializer,
    ProductImageSerializer,
    WishlistSerializer,
    CartSerializer
)

from .pagination import (
    CategoryPagination,
    ProductPagination,
    CollectionPagination
)

from accounts.admin_auth import (
    AdminJWTAuthentication,
    CustomerJWTAuthentication,
    IsAdminUser,
)


MAX_CART_QUANTITY = 10


# ==========================================
# CATEGORY LIST & CREATE
# ==========================================

@api_view(["GET", "POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def category_list_create(request):

    if request.method == "GET":

        categories = Category.objects.filter(
            is_deleted=False
        ).order_by("-created_at", "-id")

        search = request.query_params.get(
            "search", ""
        ).strip()

        if search:
            categories = categories.filter(
                name__icontains=search
            )

        paginator = CategoryPagination()

        page = paginator.paginate_queryset(
            categories,
            request
        )

        serializer = CategorySerializer(
            page,
            many=True
        )

        return paginator.get_paginated_response(
            serializer.data
        )

    serializer = CategorySerializer(
        data=request.data
    )

    if serializer.is_valid():

        serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# ==========================================
# CATEGORY DETAIL
# GET + UPDATE + SOFT DELETE
# ==========================================

@api_view(["GET", "PUT", "PATCH", "DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def category_detail(request, pk):

    category = get_object_or_404(
        Category,
        pk=pk,
        is_deleted=False
    )

    if request.method == "GET":

        serializer = CategorySerializer(category)

        return Response(serializer.data)

    elif request.method in ["PUT", "PATCH"]:

        serializer = CategorySerializer(
            category,
            data=request.data,
            partial=(request.method == "PATCH")
        )

        if serializer.is_valid():

            serializer.save()

            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    elif request.method == "DELETE":

        category.is_deleted = True
        category.save(
            update_fields=["is_deleted", "updated_at"]
        )

        return Response({
            "message": "Category deleted successfully"
        })


# ==========================================
# PUBLIC CATEGORY LIST
# ==========================================

@api_view(["GET"])
@permission_classes([AllowAny])
def public_category_list(request):

    categories = Category.objects.filter(
        is_deleted=False,
        name__in=["Women", "Men", "Couple"]
    )

    category_order = Case(
        When(name="Women", then=0),
        When(name="Men", then=1),
        When(name="Couple", then=2),
        output_field=IntegerField()
    )

    categories = categories.order_by(category_order)

    serializer = CategorySerializer(
        categories,
        many=True
    )

    return Response(serializer.data)


# ==========================================
# PUBLIC PRODUCT LIST
# SEARCH + FILTER + SORT + PAGINATION
# OFFER-AWARE FINAL PRICE
# ==========================================
@api_view(["GET"])
@permission_classes([AllowAny])
def product_list(request):

    money_field = DecimalField(
        max_digits=12,
        decimal_places=2
    )

    now = timezone.now()

    # STEP 1: BASE PRODUCTS
    products = Product.objects.filter(
        is_deleted=False,
        is_published=True,
        category__is_deleted=False,
        stock__gt=0
    ).select_related(
        "category"
    ).prefetch_related(
        "images",
        "collections"
    ).annotate(

        product_discount_price=Round(
            ExpressionWrapper(
                F("price") * (
                    Value(Decimal("100"))
                    - F("discount_percentage")
                ) / Value(Decimal("100")),
                output_field=money_field
            ),
            precision=2
        )
    )

    # STEP 2: ACTIVE OFFERS FOR EACH PRODUCT
    active_offers = Offer.objects.filter(
        is_active=True,
        start_date__lte=now,
        expiry_date__gte=now
    ).filter(
        Q(
            offer_type="product",
            product_id=OuterRef("pk")
        )
        |
        Q(
            offer_type="category",
            category_id=OuterRef("category_id"),
            category__is_deleted=False
        )
        |
        Q(
            offer_type="collection",
            collection__products=OuterRef("pk"),
            collection__is_active=True,
            collection__is_deleted=False,
        )
    ).annotate(

        raw_discount=Case(
            When(
                discount_type="percentage",
                then=ExpressionWrapper(
                    OuterRef("price")
                    * F("discount_value")
                    / Value(Decimal("100")),
                    output_field=money_field
                )
            ),
            default=F("discount_value"),
            output_field=money_field
        )

    ).annotate(

        limited_discount=Case(
            When(
                maximum_discount__isnull=False,
                raw_discount__gt=F("maximum_discount"),
                then=F("maximum_discount")
            ),
            default=F("raw_discount"),
            output_field=money_field
        )

    ).annotate(

        final_discount=Least(
            F("limited_discount"),
            OuterRef("price")
        )

    ).annotate(

        offer_final_price=Round(
            ExpressionWrapper(
                OuterRef("price") - F("final_discount"),
                output_field=money_field
            ),
            precision=2
        )

    ).order_by(
        "offer_final_price",
        "id"
    )

    # STEP 3: GET BEST OFFER PRICE
    products = products.annotate(
        best_offer_price=Subquery(
            active_offers.values("offer_final_price")[:1],
            output_field=money_field
        )
    )

    # STEP 4: SELECT LOWEST FINAL PRICE
    products = products.annotate(
        current_price=Case(
            When(
                best_offer_price__lt=F("product_discount_price"),
                then=F("best_offer_price")
            ),
            default=F("product_discount_price"),
            output_field=money_field
        )
    )

    # STEP 5: SEARCH
    search = request.query_params.get("search", "").strip()

    if search:
        products = products.filter(
            Q(name__icontains=search)
            | Q(description__icontains=search)
            | Q(category__name__icontains=search)
        )

    # STEP 6: COLLECTION FILTER
    collection = request.query_params.get("collection", "").strip()

    if collection:
        products = products.filter(
            collections__name__iexact=collection,
            collections__is_active=True,
            collections__is_deleted=False
        ).distinct()

    # STEP 7: CATEGORY FILTER
    category = request.query_params.get("category", "").strip()

    if category:

        if category.isdigit():
            products = products.filter(
                category_id=category
            )

        else:
            category_name = category.replace("-", " ").strip()

            if category_name.lower() not in {
                "women", "men", "couple"
            }:
                return Response(
                    {
                        "error": "Category must be Women, Men, or Couple."
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            products = products.filter(
                category__name__iexact=category_name
            )

    # STEP 8: PRICE FILTER
    min_price = request.query_params.get("min_price")
    max_price = request.query_params.get("max_price")

    min_value = None
    max_value = None

    try:

        if min_price not in (None, ""):
            min_value = Decimal(min_price)

            if not min_value.is_finite() or min_value < 0:
                raise InvalidOperation

        if max_price not in (None, ""):
            max_value = Decimal(max_price)

            if not max_value.is_finite() or max_value < 0:
                raise InvalidOperation

    except (InvalidOperation, ValueError, TypeError):
        return Response(
            {"error": "Price filters must be valid numbers."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if (
        min_value is not None
        and max_value is not None
        and min_value > max_value
    ):
        return Response(
            {"error": "Minimum price cannot exceed maximum price."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if min_value is not None:
        products = products.filter(
            current_price__gte=min_value
        )

    if max_value is not None:
        products = products.filter(
            current_price__lte=max_value
        )

    # STEP 9: SORT
    sort = request.query_params.get("sort")

    if sort == "price_low":
        products = products.order_by(
            "current_price", "name", "id"
        )

    elif sort == "price_high":
        products = products.order_by(
            "-current_price", "name", "id"
        )

    elif sort == "name_asc":
        products = products.order_by(
            "name", "id"
        )

    elif sort == "name_desc":
        products = products.order_by(
            "-name", "id"
        )

    else:
        products = products.order_by(
            "-created_at", "-id"
        )

    # STEP 10: PAGINATION
    paginator = ProductPagination()

    page = paginator.paginate_queryset(
        products,
        request
    )

    serializer = ProductSerializer(
        page,
        many=True,
        context={"request": request}
    )

    return paginator.get_paginated_response(
        serializer.data
    )

# ==========================================
# CUSTOMER PRODUCT DETAIL
# ==========================================

@api_view(["GET"])
@permission_classes([AllowAny])
def product_detail(request, pk):

    product = get_object_or_404(
        Product,
        pk=pk,
        is_deleted=False,
        is_published=True,
        category__is_deleted=False
    )

    serializer = ProductSerializer(
        product,
        context={"request": request}
    )

    return Response(serializer.data)


# ==========================================
# ADMIN PRODUCT LIST & CREATE
# SEARCH + FILTER + SORT + PAGINATION
# ==========================================

@api_view(["GET", "POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_product_list_create(request):

    if request.method == "GET":

        products = Product.objects.filter(
            is_deleted=False
        ).select_related(
            "category"
        ).prefetch_related(
            "images",
            "collections"
        )

        # SEARCH
        search = request.query_params.get(
            "search", ""
        ).strip()

        if search:

            products = products.filter(
                Q(name__icontains=search)
                | Q(description__icontains=search)
                | Q(category__name__icontains=search)
                | Q(collections__name__icontains=search)
            ).distinct()

        # CATEGORY FILTER
        category = request.query_params.get(
            "category", ""
        ).strip()

        if category:

            if not category.isdigit():

                return Response(
                    {"error": "Invalid category ID."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            products = products.filter(
                category_id=category
            )

        # PUBLICATION FILTER
        published = request.query_params.get(
            "published", ""
        ).lower()

        if published == "true":

            products = products.filter(
                is_published=True
            )

        elif published == "false":

            products = products.filter(
                is_published=False
            )

        # STOCK FILTER
        stock_filter = request.query_params.get(
            "stock", ""
        ).lower()

        if stock_filter == "available":

            products = products.filter(
                stock__gt=0
            )

        elif stock_filter == "out":

            products = products.filter(
                stock=0
            )

        # SORT
        sort = request.query_params.get("sort")

        if sort == "price_low":

            products = products.order_by(
                "price", "id"
            )

        elif sort == "price_high":

            products = products.order_by(
                "-price", "id"
            )

        elif sort == "name_asc":

            products = products.order_by(
                "name", "id"
            )

        elif sort == "name_desc":

            products = products.order_by(
                "-name", "id"
            )

        elif sort == "oldest":

            products = products.order_by(
                "created_at", "id"
            )

        else:

            products = products.order_by(
                "-created_at", "-id"
            )

        # PAGINATION
        paginator = ProductPagination()

        page = paginator.paginate_queryset(
            products,
            request
        )

        serializer = ProductSerializer(
            page,
            many=True,
            context={"request": request}
        )

        return paginator.get_paginated_response(
            serializer.data
        )

    # CREATE PRODUCT
    serializer = ProductSerializer(
        data=request.data
    )

    if serializer.is_valid():

        product = serializer.save()

        return Response(
            {
                "message": "Product created successfully",
                "product": ProductSerializer(
                    product,
                    context={"request": request}
                ).data
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )



# ==========================================
# ADMIN PRODUCT DETAIL
# GET + UPDATE + SOFT DELETE
# AUTO REMOVE FROM ALL CARTS WHEN UNPUBLISHED
# ==========================================

@api_view(["GET", "PUT", "PATCH", "DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_product_detail(request, pk):

    product = get_object_or_404(
        Product,
        pk=pk,
        is_deleted=False
    )

    if request.method == "GET":

        serializer = ProductSerializer(
            product,
            context={"request": request}
        )

        return Response(serializer.data)

    elif request.method in ["PUT", "PATCH"]:

        serializer = ProductSerializer(
            product,
            data=request.data,
            partial=(request.method == "PATCH"),
            context={"request": request}
        )

        if serializer.is_valid():

            updated_product = serializer.save()

            # REMOVE PRODUCT FROM EVERY CUSTOMER CART
            # WHEN ADMIN UNPUBLISHES IT

            if not updated_product.is_published:

                CartItem.objects.filter(
                    product=updated_product
                ).delete()

            return Response({
                "message": "Product updated successfully",
                "product": serializer.data
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    elif request.method == "DELETE":

        product.is_deleted = True

        product.save(
            update_fields=["is_deleted", "updated_at"]
        )

        # REMOVE FROM EVERY CUSTOMER CART

        CartItem.objects.filter(
            product=product
        ).delete()

        return Response({
            "message": "Product deleted successfully"
        })



# ==========================================
# ADMIN COLLECTION LIST & CREATE
# SEARCH + STATUS FILTER + PAGINATION
# ==========================================

@api_view(["GET", "POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_collection_list_create(request):

    if request.method == "GET":

        collections = Collection.objects.filter(
            is_deleted=False
        ).order_by("-created_at", "-id")

        # SEARCH
        search = request.query_params.get(
            "search", ""
        ).strip()

        if search:

            collections = collections.filter(
                name__icontains=search
            )

        # STATUS FILTER
        status_filter = request.query_params.get(
            "status", ""
        ).strip().lower()

        if status_filter == "active":

            collections = collections.filter(
                is_active=True
            )

        elif status_filter == "inactive":

            collections = collections.filter(
                is_active=False
            )

        elif status_filter not in ("", "all"):

            return Response(
                {
                    "error": (
                        "Status must be active, inactive, or all."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # PAGINATION
        paginator = CollectionPagination()

        page = paginator.paginate_queryset(
            collections,
            request
        )

        serializer = CollectionSerializer(
            page,
            many=True
        )

        return paginator.get_paginated_response(
            serializer.data
        )

    # CREATE COLLECTION
    serializer = CollectionSerializer(
        data=request.data
    )

    if serializer.is_valid():

        collection = serializer.save()

        return Response(
            {
                "message": "Collection created successfully",
                "collection": CollectionSerializer(
                    collection
                ).data
            },
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


# ==========================================
# ADMIN COLLECTION DETAIL
# GET + UPDATE + SOFT DELETE
# ==========================================

@api_view(["GET", "PUT", "PATCH", "DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_collection_detail(request, pk):

    collection = get_object_or_404(
        Collection,
        pk=pk,
        is_deleted=False
    )

    if request.method == "GET":

        serializer = CollectionSerializer(collection)

        return Response(serializer.data)

    elif request.method in ["PUT", "PATCH"]:

        serializer = CollectionSerializer(
            collection,
            data=request.data,
            partial=(request.method == "PATCH")
        )

        if serializer.is_valid():

            serializer.save()

            return Response({
                "message": "Collection updated successfully",
                "collection": serializer.data
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    elif request.method == "DELETE":

        collection.is_deleted = True
        collection.is_active = False

        collection.save(
            update_fields=[
                "is_deleted",
                "is_active",
                "updated_at"
            ]
        )

        return Response({
            "message": "Collection deleted successfully"
        })


# ==========================================
# ADMIN PRODUCT IMAGE UPLOAD
# MULTIPLE IMAGE UPLOAD + VALIDATION
# ==========================================

@api_view(["POST"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_product_image_upload(request, pk):

    product = Product.objects.filter(
        id=pk,
        is_deleted=False
    ).first()

    if not product:

        return Response(
            {"message": "Product not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    images = request.FILES.getlist("images")

    if not images:

        return Response(
            {"message": "Please upload at least one image"},
            status=status.HTTP_400_BAD_REQUEST
        )

    max_images = 5
    current_image_count = product.images.count()
    if current_image_count + len(images) > max_images:
        remaining = max(0, max_images - current_image_count)
        return Response(
            {
                "error": (
                    f"A product can have at most {max_images} images. "
                    f"You can add {remaining} more."
                )
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    allowed_formats = {"JPEG", "PNG", "WEBP"}
    max_size = 10 * 1024 * 1024

    # VALIDATE ALL IMAGES BEFORE SAVING
    for image in images:

        if image.size > max_size:

            return Response(
                {
                    "error": (
                        f"{image.name} exceeds the 10 MB limit."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            image.seek(0)

            with Image.open(image) as img:

                image_format = img.format
                img.verify()

            if image_format not in allowed_formats:

                return Response(
                    {
                        "error": (
                            f"{image.name} has an unsupported format. "
                            "Use JPG, JPEG, PNG or WEBP."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            image.seek(0)

        except (
            UnidentifiedImageError,
            OSError,
            ValueError
        ):

            return Response(
                {
                    "error": (
                        f"{image.name} is not a valid image."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

    uploaded_images = []

    has_primary = product.images.filter(
        is_primary=True
    ).exists()

    for index, image in enumerate(images):

        product_image = ProductImage.objects.create(
            product=product,
            image=image,
            is_primary=(
                not has_primary and index == 0
            )
        )

        uploaded_images.append(product_image)

    serializer = ProductImageSerializer(
        uploaded_images,
        many=True,
        context={"request": request}
    )

    return Response(
        {
            "message": "Images uploaded successfully",
            "images": serializer.data
        },
        status=status.HTTP_201_CREATED
    )


# ==========================================
# ADMIN PRODUCT IMAGE DELETE
# ==========================================

@api_view(["DELETE"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_product_image_delete(request, pk, image_id):

    product = Product.objects.filter(
        id=pk,
        is_deleted=False
    ).first()

    if not product:

        return Response(
            {"error": "Product not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    image = ProductImage.objects.filter(
        id=image_id,
        product=product
    ).first()

    if not image:

        return Response(
            {"error": "Image not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    was_primary = image.is_primary

    image.delete()

    if was_primary:

        next_image = product.images.order_by(
            "created_at", "id"
        ).first()

        if next_image:

            next_image.is_primary = True

            next_image.save(
                update_fields=["is_primary"]
            )

    return Response({
        "message": "Image deleted successfully"
    })


# ==========================================
# ADMIN SET PRIMARY PRODUCT IMAGE
# ==========================================

@api_view(["PATCH"])
@authentication_classes([AdminJWTAuthentication])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_product_set_primary_image(request, pk, image_id):

    product = Product.objects.filter(
        id=pk,
        is_deleted=False
    ).first()

    if not product:

        return Response(
            {"error": "Product not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    image = ProductImage.objects.filter(
        id=image_id,
        product=product
    ).first()

    if not image:

        return Response(
            {"error": "Image not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    product.images.update(
        is_primary=False
    )

    image.is_primary = True

    image.save(
        update_fields=["is_primary"]
    )

    return Response({
        "message": "Primary image updated successfully",
        "image": ProductImageSerializer(
            image,
            context={"request": request}
        ).data
    })


# ==========================================
# WISHLIST API
# VIEW + ADD
# ==========================================

@api_view(["GET", "POST"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def wishlist_list_create(request):

    if request.method == "GET":

        wishlist = Wishlist.objects.filter(
            user=request.user,
            product__is_deleted=False,
            product__is_published=True,
            product__category__is_deleted=False
        ).select_related(
            "product",
            "product__category"
        ).prefetch_related(
            "product__images",
            "product__collections"
        )

        serializer = WishlistSerializer(
            wishlist,
            many=True,
            context={"request": request}
        )

        return Response(serializer.data)

    product_id = request.data.get("product")

    if not product_id:

        return Response(
            {"error": "Product ID is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    product = Product.objects.filter(
        id=product_id,
        is_deleted=False,
        is_published=True,
        category__is_deleted=False
    ).first()

    if not product:

        return Response(
            {"error": "Product not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    wishlist_item, created = Wishlist.objects.get_or_create(
        user=request.user,
        product=product
    )

    serializer = WishlistSerializer(
        wishlist_item,
        context={"request": request}
    )

    return Response(
        {
            "message": (
                "Product added to wishlist successfully"
                if created
                else "Product already exists in wishlist"
            ),
            "wishlist": serializer.data
        },
        status=(
            status.HTTP_201_CREATED
            if created
            else status.HTTP_200_OK
        )
    )


# ==========================================
# REMOVE WISHLIST ITEM
# ==========================================

@api_view(["DELETE"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def wishlist_delete(request, pk):

    wishlist_item = Wishlist.objects.filter(
        id=pk,
        user=request.user
    ).first()

    if not wishlist_item:

        return Response(
            {"error": "Wishlist item not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    wishlist_item.delete()

    return Response({
        "message": "Product removed from wishlist successfully"
    })


# ==========================================
# CHECK WISHLIST STATUS
# ==========================================

@api_view(["GET"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def wishlist_check(request, product_id):

    is_wishlisted = Wishlist.objects.filter(
        user=request.user,
        product_id=product_id
    ).exists()

    return Response({
        "product_id": product_id,
        "is_wishlisted": is_wishlisted
    })


# ==========================================
# ADD TO CART
# ==========================================

@api_view(["POST"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def add_to_cart(request):

    product_id = request.data.get("product_id")
    quantity = request.data.get("quantity", 1)

    try:

        quantity = int(quantity)

        if quantity < 1 or quantity > MAX_CART_QUANTITY:
            raise ValueError

    except (ValueError, TypeError):

        return Response(
            {
                "error": (
                    f"Quantity must be between "
                    f"1 and {MAX_CART_QUANTITY}."
                )
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    if not product_id:

        return Response(
            {"error": "Product ID is required"},
            status=status.HTTP_400_BAD_REQUEST
        )

    product = Product.objects.filter(
        id=product_id,
        is_deleted=False,
        is_published=True,
        category__is_deleted=False
    ).first()

    if not product:

        return Response(
            {"error": "Product not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    if product.stock <= 0:

        return Response(
            {"error": "Product is out of stock"},
            status=status.HTTP_400_BAD_REQUEST
        )

    if quantity > product.stock:

        return Response(
            {"error": "Requested quantity exceeds available stock"},
            status=status.HTTP_400_BAD_REQUEST
        )

    cart, _ = Cart.objects.get_or_create(
        user=request.user
    )

    cart_item, created = CartItem.objects.get_or_create(
        cart=cart,
        product=product,
        defaults={"quantity": quantity}
    )

    if not created:

        new_quantity = cart_item.quantity + quantity

        if new_quantity > min(
            product.stock,
            MAX_CART_QUANTITY
        ):

            return Response(
                {
                    "error": (
                        "Requested quantity exceeds available stock"
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        cart_item.quantity = new_quantity
        cart_item.save()

    # REMOVE FROM WISHLIST AFTER ADDING TO CART
    Wishlist.objects.filter(
        user=request.user,
        product=product
    ).delete()

    return Response(
        {
            "message": "Product added to cart successfully",
            "cart": CartSerializer(
                cart,
                context={"request": request}
            ).data
        },
        status=status.HTTP_200_OK
    )


# ==========================================
# VIEW CART
# ==========================================

@api_view(["GET"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def view_cart(request):

    cart, _ = Cart.objects.get_or_create(
        user=request.user
    )

    serializer = CartSerializer(
        cart,
        context={"request": request}
    )

    return Response(
        serializer.data,
        status=status.HTTP_200_OK
    )


# ==========================================
# UPDATE CART QUANTITY
# ==========================================

@api_view(["PATCH"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def update_cart_item(request, pk):

    cart_item = CartItem.objects.filter(
        id=pk,
        cart__user=request.user
    ).select_related(
        "product",
        "product__category"
    ).first()

    if not cart_item:

        return Response(
            {"error": "Cart item not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    quantity = request.data.get("quantity")

    try:

        quantity = int(quantity)

        if quantity < 1 or quantity > MAX_CART_QUANTITY:
            raise ValueError

    except (ValueError, TypeError):

        return Response(
            {
                "error": (
                    f"Quantity must be between "
                    f"1 and {MAX_CART_QUANTITY}."
                )
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    product = cart_item.product

    if (
        product.is_deleted
        or not product.is_published
        or product.category.is_deleted
    ):

        return Response(
            {"error": "This product is no longer available"},
            status=status.HTTP_400_BAD_REQUEST
        )

    if quantity > product.stock:

        return Response(
            {"error": "Requested quantity exceeds available stock"},
            status=status.HTTP_400_BAD_REQUEST
        )

    cart_item.quantity = quantity
    cart_item.save()

    return Response(
        {
            "message": "Cart quantity updated successfully",
            "cart": CartSerializer(
                cart_item.cart,
                context={"request": request}
            ).data
        },
        status=status.HTTP_200_OK
    )


# ==========================================
# REMOVE CART ITEM
# ==========================================

@api_view(["DELETE"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def remove_cart_item(request, pk):

    cart_item = CartItem.objects.filter(
        id=pk,
        cart__user=request.user
    ).first()

    if not cart_item:

        return Response(
            {"error": "Cart item not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    cart_item.delete()

    return Response({
        "message": "Item removed from cart successfully"
    })


# ==========================================
# CLEAR CART
# ==========================================

@api_view(["DELETE"])
@authentication_classes([CustomerJWTAuthentication])
@permission_classes([IsAuthenticated])
def clear_cart(request):

    cart = Cart.objects.filter(
        user=request.user
    ).first()

    if not cart:

        return Response({
            "message": "Cart is already empty"
        })

    cart.items.all().delete()

    return Response({
        "message": "Cart cleared successfully"
    })
