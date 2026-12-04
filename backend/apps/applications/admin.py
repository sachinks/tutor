from django.contrib import admin

from .models import TeacherApplication


@admin.register(TeacherApplication)
class TeacherApplicationAdmin(admin.ModelAdmin):
    """Read-only here: decisions are made in the console so role grants and messages follow the rules (D68)."""

    list_display = ("user", "status", "city", "created_at", "decided_by")
    list_filter = ("status",)

    def has_change_permission(self, request, obj=None):
        return False

    def has_add_permission(self, request):
        return False
