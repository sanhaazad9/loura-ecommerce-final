from django.db import migrations


CATEGORIES = ["Women", "Men", "Adjustable", "Couple"]


def add_customer_categories(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Product = apps.get_model("products", "Product")
    database = schema_editor.connection.alias

    for name in CATEGORIES:
        category = Category.objects.using(database).filter(name__iexact=name).first()
        if category:
            category.name = name
            category.is_deleted = False
            category.save(using=database, update_fields=["name", "is_deleted"])
        else:
            Category.objects.using(database).create(name=name, is_deleted=False)

    # Retire the old generic option when it has no products attached. If it
    # does contain products, preserve them while omitting it from the public
    # customer category list.
    old_rings = Category.objects.using(database).filter(name__iexact="Rings")
    if old_rings.exists() and not Product.objects.using(database).filter(
        category_id__in=old_rings.values("id")
    ).exists():
        old_rings.update(is_deleted=True)


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0006_product_highlights_discount"),
    ]

    operations = [
        migrations.RunPython(add_customer_categories, migrations.RunPython.noop),
    ]
