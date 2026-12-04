"""Teacher applications (T1, T2, A6; D68). A teacher signs up and applies in one step; operations approve per
subject, class and role, which creates scoped role grants, or turn it down with a note."""

from django.conf import settings
from django.db import models


class TeacherApplication(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "submitted", "Under review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Not this time"

    class Mode(models.TextChoices):
        ONLINE = "online", "Online"
        CENTRE = "centre", "At a centre"
        BOTH = "both", "Both"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="teacher_application")
    subjects = models.JSONField(help_text="Subject slugs.")
    class_numbers = models.JSONField(help_text="6–12.")
    boards = models.JSONField(default=list, help_text="Board codes.")
    roles = models.JSONField(help_text="author and/or batch_teacher.")
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.ONLINE)
    city = models.CharField(max_length=80)
    qualifications = models.TextField()
    experience = models.TextField()
    sample = models.TextField(help_text="A short explanation of one idea, written for a student.")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SUBMITTED)
    note = models.TextField(blank=True, help_text="Shown to the applicant.")
    granted = models.JSONField(default=list, blank=True, help_text="[{role, subject, class_number}] on approval.")
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Application {self.user_id} ({self.status})"
