from django.conf import settings
from django.db import models


class ExploratoryResult(models.Model):
    """A saved exploratory-test result (S3). Saved only when a student with parental consent chooses to (D60)."""

    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="exploratory_results")
    version = models.CharField(max_length=30)
    answers = models.JSONField()
    percent = models.JSONField(help_text="Percent per area: science, commerce, humanities, ai.")
    top_area = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.student} → {self.top_area} ({self.created_at:%Y-%m-%d})"


class Warmup(models.Model):
    """An adaptive warm-up check before a course (S6, D61): one question per skill, stepping down to earlier-class
    prerequisites when an answer is wrong, at most MAX_QUESTIONS. Answers become first mastery evidence."""

    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "In progress"
        DONE = "done", "Done"

    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="warmups")
    course = models.ForeignKey("catalogue.Course", on_delete=models.CASCADE, related_name="+")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.IN_PROGRESS)
    queue = models.JSONField(default=list, help_text="Skill ids still to probe, front first.")
    probed = models.JSONField(default=dict, help_text="skill id → true/false (answered correctly).")
    current = models.JSONField(null=True, blank=True, help_text="{skill, version}: the question on screen.")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        return f"{self.student} warm-up for {self.course} ({self.status})"
