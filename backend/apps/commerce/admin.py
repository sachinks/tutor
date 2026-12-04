from django.contrib import admin, messages

from apps.core.http import client_ip
from apps.core.money import rupee_column

from . import services
from .models import EnrolmentRequest, Entitlement, Order


@admin.register(Entitlement)
class EntitlementAdmin(admin.ModelAdmin):
    list_display = ("student", "product_type", "product_id", "source", "starts_at", "ends_at", "revoked_at")
    list_filter = ("product_type", "source")
    search_fields = ("student__full_name", "student__email", "student__mobile", "product_id")
    raw_id_fields = ("student", "order")


@admin.register(EnrolmentRequest)
class EnrolmentRequestAdmin(admin.ModelAdmin):
    price = rupee_column("price_paise")
    list_display = ("title", "student", "price", "status", "created_at", "decided_at")
    list_filter = ("status", "product_type")
    search_fields = ("title", "student__full_name", "student__email", "student__mobile")
    exclude = ("price_paise",)
    readonly_fields = [f.name for f in EnrolmentRequest._meta.fields if f.name != "price_paise"] + ["price"]

    def has_add_permission(self, request):
        return False  # requests come from students only


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    """Payments and support (A7). Refunds are manual in v1: the action below ends access at once and is audited."""

    amount = rupee_column("amount_paise", "Amount (₹)")
    list_display = ("number", "parent", "student", "amount", "provider", "status", "paid_at", "refunded_at")
    list_filter = ("status", "provider", "method")
    search_fields = ("number", "parent__full_name", "parent__email", "parent__mobile", "student__full_name")
    exclude = ("amount_paise",)
    readonly_fields = [f.name for f in Order._meta.fields if f.name != "amount_paise"] + ["amount"]
    actions = ["refund_selected"]

    def has_add_permission(self, request):
        return False  # orders come from the checkout only

    @admin.action(description="Refund selected payments (access ends at once)")
    def refund_selected(self, request, queryset):
        for order in queryset:
            services.refund(order, request.user, "Refunded by operations", ip=client_ip(request))
        self.message_user(request, f"Refunded {queryset.count()} payment(s).", messages.SUCCESS)
