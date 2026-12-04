from django.urls import path

from .views import (
    register,
    google_login,
    register_with_otp,
    verify_registration_otp,
    login,
    resend_otp,
    forgot_password,
    verify_forgot_password_otp,
    reset_password,
    user_profile,
    resend_forgot_password_otp,
    admin_login,
    admin_customers,
    admin_customer_block,
    customer_addresses,
    customer_address_detail,
    change_password,
    request_email_change,
    verify_email_change,
    refresh_access_token,
    customer_logout,
)

from .admin_settings import admin_settings, admin_change_password


urlpatterns = [
    path("register/", register, name="register"),

    path("register-otp/", register_with_otp, name="register_with_otp"),

    path(
        "verify-registration-otp/",
        verify_registration_otp,
        name="verify_registration_otp"
    ),

    path("login/", login, name="login"),

    path("google-login/", google_login, name="google_login"),

    path("resend-otp/", resend_otp, name="resend_otp"),

    path("forgot-password/", forgot_password),

    path("verify-forgot-password-otp/", verify_forgot_password_otp),

    path("reset-password/", reset_password),

    path("profile/", user_profile, name="user_profile"),

    path(
        "resend-forgot-password-otp/",
        resend_forgot_password_otp
    ),

    # ADMIN
    path("admin/login/", admin_login, name="admin_login"),

    path("admin/settings/", admin_settings, name="admin_settings"),

    path(
        "admin/change-password/",
        admin_change_password,
        name="admin_change_password"
    ),

    path("admin/customers/", admin_customers, name="admin_customers"),

    path(
        "admin/customers/<int:user_id>/block/",
        admin_customer_block,
        name="admin_customer_block"
    ),

    # CUSTOMER ADDRESSES
    path("addresses/", customer_addresses, name="customer_addresses"),

    path(
        "addresses/<int:address_id>/",
        customer_address_detail,
        name="customer_address_detail"
    ),

    # PASSWORD
    path("change-password/", change_password, name="change_password"),

    # EMAIL CHANGE
    path(
        "request-email-change/",
        request_email_change,
        name="request_email_change"
    ),

    path(
        "verify-email-change/",
        verify_email_change,
        name="verify_email_change"
    ),

    # REFRESH TOKEN
    path(
        "refresh/",
        refresh_access_token,
        name="refresh-token"
    ),

    # LOGOUT
    path(
        "logout/",
        customer_logout,
        name="customer-logout"
    ),
]