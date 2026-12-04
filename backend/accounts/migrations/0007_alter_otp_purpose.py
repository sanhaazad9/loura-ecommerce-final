from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0006_user_role")]

    operations = [
        migrations.AlterField(
            model_name="otp",
            name="purpose",
            field=models.CharField(
                choices=[
                    ("EMAIL_VERIFICATION", "Email Verification"),
                    ("PASSWORD_RESET", "Password Reset"),
                    ("EMAIL_CHANGE", "Email Change"),
                ],
                max_length=30,
            ),
        ),
    ]
