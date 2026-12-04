import secrets
from datetime import timedelta

from django.utils import timezone
from django.contrib.auth.hashers import make_password
from django.core.mail import send_mail


from .models import Otp


def generate_otp(email, purpose):

    otp = str(secrets.randbelow(900000) + 100000)

    otp_hash = make_password(otp)

    expires_at = timezone.now() + timedelta(minutes=5)

    Otp.objects.create(
        email=email,
        otp_hash=otp_hash,
        purpose=purpose,
        expires_at=expires_at
    )

    return otp


def send_otp_email(email, otp, purpose):

    subject = "Ring - OTP Verification"

    message = f"""
Your OTP is: {otp}

Purpose: {purpose}

This OTP expires in 5 minutes.
"""

    send_mail(
        subject,
        message,
        None,
        [email],
        fail_silently=False
    )
