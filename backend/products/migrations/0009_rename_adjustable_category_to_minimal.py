from django.db import migrations


def rename_adjustable_category(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Product = apps.get_model("products", "Product")
    database = schema_editor.connection.alias

    adjustable_categories = Category.objects.using(database).filter(name__iexact="Adjustable")
    for adjustable in adjustable_categories:
        minimal = Category.objects.using(database).filter(name__iexact="Minimal").exclude(pk=adjustable.pk).first()
        if minimal:
            Product.objects.using(database).filter(category_id=adjustable.pk).update(category_id=minimal.pk)
            adjustable.is_deleted = True
            adjustable.save(using=database, update_fields=["is_deleted"])
        else:
            adjustable.name = "Minimal"
            adjustable.save(using=database, update_fields=["name"])

    # Ensure a Minimal category exists on databases that were seeded before
    # the customer category migration ran.
    if not Category.objects.using(database).filter(name__iexact="Minimal", is_deleted=False).exists():
        Category.objects.using(database).create(name="Minimal", is_deleted=False)


class Migration(migrations.Migration):
    dependencies = [("products", "0008_collection_is_deleted")]

    operations = [migrations.RunPython(rename_adjustable_category, migrations.RunPython.noop)]
