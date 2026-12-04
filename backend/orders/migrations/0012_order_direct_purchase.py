from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('orders', '0011_refund_gateway_reference_refund_refund_method'),
    ]

    operations = [
        migrations.AddField(
            model_name='order',
            name='direct_purchase',
            field=models.BooleanField(default=False),
        ),
    ]
