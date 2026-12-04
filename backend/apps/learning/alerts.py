"""What a parent should look at now, across all their children (P3; D65). Computed live, nothing stored:

    safety    a high or critical tutor flag our team hasn't closed (D64)       → the child's page, AI tutor part
    waiting   a child waiting for this parent's approval                       → the approval link sent to them
    inactive  a child who studied before but not in the last 7 days           → the child's page
    weak      skills marked "needs practice" recently                         → the child's page

Most serious first. The wording is for parents: no scores out of context, no blame.
"""

from datetime import timedelta

from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import GuardianLink, StudentProfile
from apps.assessment.models import Attempt
from apps.tutor.models import SafetyFlag

from .models import LessonProgress, MasteryState

INACTIVE_DAYS = 7
WEAK_RECENT_DAYS = 14
WEAK_MIN = 2
ORDER = {"safety": 0, "waiting": 1, "inactive": 2, "weak": 3}


def _last_activity(child):
    times = [
        LessonProgress.objects.filter(student=child).aggregate(t=Max("first_opened_at"))["t"],
        LessonProgress.objects.filter(student=child).aggregate(t=Max("finished_at"))["t"],
        Attempt.objects.filter(student=child).aggregate(t=Max("submitted_at"))["t"],
    ]
    times = [t for t in times if t]
    return max(times) if times else None


def parent_alerts(parent) -> list[dict]:
    now = timezone.now()
    links = GuardianLink.objects.filter(parent=parent, ended_at__isnull=True).select_related("student__student_profile")
    alerts = []
    for link in links:
        child = link.student
        profile = getattr(child, "student_profile", None)
        if profile is None or profile.status == StudentProfile.Status.DELETED:
            continue
        name = child.full_name.split(" ")[0] or child.full_name
        page = f"/children/{child.pk}"
        base = {"child_id": child.pk, "child_name": child.full_name}

        flags = SafetyFlag.objects.filter(conversation__student=child, parent_visible=True).exclude(
            status=SafetyFlag.Status.CLOSED
        )
        if flags.exists():
            critical = flags.filter(severity=SafetyFlag.Severity.CRITICAL).exists()
            alerts.append(
                {
                    **base,
                    "kind": "safety",
                    "tone": "danger" if critical else "warn",
                    "title": f"{name}'s chat with the AI tutor needs your attention",
                    "body": f"{name} wrote something that worried our safety checks. You can read the whole chat.",
                    "href": f"{page}#ai-tutor",
                    "at": flags.aggregate(t=Max("created_at"))["t"],
                }
            )

        if profile.status == StudentProfile.Status.AWAITING_CONSENT:
            alerts.append(
                {
                    **base,
                    "kind": "waiting",
                    "tone": "accent",
                    "title": f"{name} is waiting for your approval",
                    "body": "Open the approval link we sent to your phone or email to let them start learning.",
                    "href": None,
                    "at": child.date_joined,
                }
            )
            continue
        if profile.status != StudentProfile.Status.ACTIVE:
            continue

        last = _last_activity(child)
        if last and last < now - timedelta(days=INACTIVE_DAYS):
            days = (now - last).days
            alerts.append(
                {
                    **base,
                    "kind": "inactive",
                    "tone": "muted",
                    "title": f"{name} hasn't studied for {days} days",
                    "body": "A short lesson today keeps the habit going. Today's lesson is waiting on their home page.",
                    "href": page,
                    "at": last,
                }
            )

        weak = MasteryState.objects.filter(
            student=child, level=MasteryState.Level.WEAK, updated_at__gte=now - timedelta(days=WEAK_RECENT_DAYS)
        ).count()
        if weak >= WEAK_MIN:
            alerts.append(
                {
                    **base,
                    "kind": "weak",
                    "tone": "muted",
                    "title": f"{name} could use practice on {weak} skills",
                    "body": "They show up in their daily review. Asking them to explain one to you helps too.",
                    "href": page,
                    "at": now,
                }
            )
    alerts.sort(key=lambda a: (ORDER[a["kind"]], a["child_name"]))
    return alerts
