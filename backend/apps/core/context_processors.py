"""Template context shared by Django's own pages (the admin)."""

from django.conf import settings


def operator_notice(request):
    """D48: on a deployed instance the admin home reminds the operator to check the AI provider's terms."""
    return {"tutor_operator_notice": settings.TUTOR_DEPLOYED}
