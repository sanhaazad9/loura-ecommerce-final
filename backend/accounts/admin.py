from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User
from .models import Otp, Address


@admin.register(User)
class LouraUserAdmin(UserAdmin):
    list_display = (*UserAdmin.list_display, "role")
    fieldsets = (*UserAdmin.fieldsets, ("Loura access", {"fields": ("role",)}))
    add_fieldsets = (*UserAdmin.add_fieldsets, ("Loura access", {"fields": ("role",)}))


admin.site.register(Otp)
admin.site.register(Address)
