from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0005_cart_cartitem"),
    ]

    operations = [
        migrations.AddField(
            model_name="product",
            name="highlights",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="product",
            name="discount_percentage",
            field=models.PositiveSmallIntegerField(default=0),
        ),
    ]
