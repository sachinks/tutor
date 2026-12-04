"""Operations set up centres, batches and sessions here (A5, D67); teachers mark attendance on the web."""

from django.contrib import admin

from .models import Attendance, Batch, Centre, Session


@admin.register(Centre)
class CentreAdmin(admin.ModelAdmin):
    list_display = ("name", "city")


class SessionInline(admin.TabularInline):
    model = Session
    extra = 0
    fields = ("starts_at", "duration_minutes", "meeting_url", "room", "lesson", "status")


@admin.register(Batch)
class BatchAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "mode", "teacher", "seats", "starts_on", "ends_on", "status")
    list_filter = ("status", "mode", "course")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [SessionInline]


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ("session", "student", "status", "marked_by", "marked_at")
    list_filter = ("status",)

    def has_add_permission(self, request):
        return False  # teachers mark attendance on the web
