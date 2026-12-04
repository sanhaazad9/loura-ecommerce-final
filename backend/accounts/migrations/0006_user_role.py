from django.db import migrations, models


def backfill_roles(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(is_staff=True).update(role="ADMIN")
    User.objects.filter(is_staff=False).update(role="CUSTOMER")


def reverse_backfill_roles(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.update(role="CUSTOMER")


class Migration(migrations.Migration):
    dependencies = [("accounts", "0005_address")]

    operations = [
        migrations.AddField(
            model_name="user",
            name="role",
            field=models.CharField(
                choices=[("ADMIN", "Admin"), ("CUSTOMER", "Customer")],
                default="CUSTOMER",
                max_length=10,
            ),
        ),
        migrations.RunPython(backfill_roles, reverse_backfill_roles),
    ]
