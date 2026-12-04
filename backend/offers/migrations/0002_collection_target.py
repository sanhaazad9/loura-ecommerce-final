from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("offers", "0001_initial"),
        ("products", "0010_remove_minimal_category"),
    ]

    operations = [
        migrations.AlterField(
            model_name="offer",
            name="offer_type",
            field=models.CharField(
                choices=[
                    ("product", "Product Offer"),
                    ("category", "Category Offer"),
                    ("collection", "Collection Offer"),
                ],
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="offer",
            name="collection",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="offers",
                to="products.collection",
            ),
        ),
    ]
