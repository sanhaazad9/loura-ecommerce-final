from django.db import migrations


def retire_minimal_category(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Category.objects.using(schema_editor.connection.alias).filter(
        name__iexact="Minimal"
    ).update(is_deleted=True)


def restore_minimal_category(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Category.objects.using(schema_editor.connection.alias).filter(
        name__iexact="Minimal"
    ).update(is_deleted=False)


class Migration(migrations.Migration):
    dependencies = [("products", "0009_rename_adjustable_category_to_minimal")]

    operations = [
        migrations.RunPython(retire_minimal_category, restore_minimal_category),
    ]
