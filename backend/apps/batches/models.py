"""Live batches (D7, D8; D67): a teacher runs a course for a group on a meeting link or at a centre. TUTOR keeps the
record around the class (who is in it, when it meets, who came); the class itself happens elsewhere."""

import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.catalogue.models import PublishStatus


class Centre(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    city = models.CharField(max_length=80, default="Kolkata")
    address = models.TextField()

    def __str__(self):
        return f"{self.name}, {self.city}"


class Batch(models.Model):
    class Mode(models.TextChoices):
        ONLINE = "online", "Online"
        CENTRE = "centre", "At a centre"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(max_length=150, unique=True)
    title = models.CharField(max_length=150)
    course = models.ForeignKey("catalogue.Course", on_delete=models.PROTECT, related_name="batches")
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.ONLINE)
    centre = models.ForeignKey(Centre, on_delete=models.PROTECT, null=True, blank=True, related_name="batches")
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="batches_taught")
    seats = models.PositiveSmallIntegerField(default=20)
    price_paise = models.PositiveIntegerField(help_text="Whole paise for the whole batch; includes the course.")
    schedule = models.CharField(max_length=120, help_text='Shown to families, e.g. "Tue and Thu, 5–6 pm".')
    starts_on = models.DateField()
    ends_on = models.DateField()
    status = models.CharField(max_length=10, choices=PublishStatus.choices, default=PublishStatus.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["starts_on", "title"]
        verbose_name_plural = "batches"

    def __str__(self):
        return self.title

    def clean(self):
        if self.mode == self.Mode.CENTRE and not self.centre_id:
            raise ValidationError({"centre": "A centre batch needs a centre."})
        if self.mode == self.Mode.ONLINE and self.centre_id:
            raise ValidationError({"centre": "An online batch has no centre."})
        if self.ends_on and self.starts_on and self.ends_on < self.starts_on:
            raise ValidationError({"ends_on": "The batch must end after it starts."})


class Session(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        DONE = "done", "Held"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch = models.ForeignKey(Batch, on_delete=models.CASCADE, related_name="sessions")
    starts_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField(default=60)
    meeting_url = models.URLField(
        blank=True, help_text="Online batches: shown only to enrolled students and the teacher."
    )
    room = models.CharField(max_length=80, blank=True, help_text="Centre batches.")
    lesson = models.ForeignKey(
        "catalogue.Lesson", on_delete=models.SET_NULL, null=True, blank=True, related_name="+", help_text="Topic"
    )
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SCHEDULED)

    class Meta:
        ordering = ["starts_at"]
        indexes = [models.Index(fields=["batch", "starts_at"], name="batch_session_time_idx")]

    def __str__(self):
        return f"{self.batch} · {self.starts_at:%d %b %H:%M}"


class Attendance(models.Model):
    class Status(models.TextChoices):
        PRESENT = "present", "Present"
        LATE = "late", "Late"
        ABSENT = "absent", "Absent"

    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name="attendance")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="attendance")
    status = models.CharField(max_length=10, choices=Status.choices)
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    marked_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["session", "student"], name="one_attendance_per_session")]

    def __str__(self):
        return f"{self.student_id} {self.status} {self.session_id}"
