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
