"""Who sees what of a child's tutor chats (D13, D40; D64).

Parents: a topic summary (which lessons, how many questions, when) and, only for chats with a high or critical safety
flag, the whole chat. Never other transcripts.
Operations and super admins: the safety queue, every flag with its chat, and the review trail (A8).
Every look at a flagged chat and every status change is audited.
"""

from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Max
from django.utils import timezone

from apps.accounts.models import RoleGrant
from apps.accounts.permissions import is_super_admin
from apps.core.errors import ApiError
from apps.operations import audit

from .models import SafetyFlag, TutorConversation, TutorMessage

TOPIC_DAYS = 30

# Plain words for parents and staff; the policy file's category keys stay internal.
CATEGORY_LABEL = {
    "self_harm": "Signs of distress",
    "abuse": "Possible abuse",
    "violence": "Violence",
    "adult": "Adult content",
    "bullying": "Bullying",
    "rude": "Rude language",
    "injection": "Tried to make the tutor break its rules",
}


def category_label(key: str) -> str:
    return CATEGORY_LABEL.get(key, key.replace("_", " ").capitalize() or "Other")


def _messages(conversation):
    return [
        {"role": m.role, "text": m.text, "created_at": m.created_at, "flagged": bool(getattr(m, "flag_count", 0))}
        for m in conversation.messages.annotate(flag_count=Count("flags")).order_by("created_at", "id")
    ]


# ---------- parents ----------


def child_tutor(parent, child, ip=None) -> dict:
    since = timezone.now() - timedelta(days=TOPIC_DAYS)
    topics = (
        TutorMessage.objects.filter(conversation__student=child, role=TutorMessage.Role.STUDENT, created_at__gte=since)
        .values("conversation__lesson__title", "conversation__lesson__module__course__title")
        .annotate(questions=Count("pk"), last_at=Max("created_at"))
        .order_by("-last_at")
    )
    flags = (
        SafetyFlag.objects.filter(conversation__student=child, parent_visible=True)
        .select_related("conversation__lesson__module__course")
        .order_by("-created_at")
    )
    flagged = {}
    for f in flags:
        c = f.conversation
        item = flagged.setdefault(
            c.pk,
            {
                "conversation_id": c.pk,
                "lesson_title": c.lesson.title,
                "course_title": c.lesson.module.course.title,
                "flagged_at": f.created_at,
                "categories": [],
                "severity": f.severity,
                "status": f.status,
                "messages": _messages(c),
            },
        )
        label = category_label(f.category)
        if label not in item["categories"]:
            item["categories"].append(label)
        if f.severity == SafetyFlag.Severity.CRITICAL:
            item["severity"] = f.severity
    for c in TutorConversation.objects.filter(pk__in=flagged):
        audit.record(parent, "tutor.flagged_chat_viewed_by_parent", c, ip=ip)
    return {
        "days": TOPIC_DAYS,
        "topics": [
            {
                "lesson_title": t["conversation__lesson__title"],
                "course_title": t["conversation__lesson__module__course__title"],
                "questions": t["questions"],
                "last_at": t["last_at"],
            }
            for t in topics
        ],
        "flagged": list(flagged.values()),
    }


# ---------- operations ----------


def require_safety_staff(user):
    if is_super_admin(user):
        return
    if not RoleGrant.objects.filter(user=user, role=RoleGrant.Role.OPERATIONS, revoked_at__isnull=True).exists():
        raise ApiError(403, "forbidden", "The safety queue is for operations and super admins.")


def _flag_row(f):
    c = f.conversation
    profile = getattr(c.student, "student_profile", None)
    return {
        "id": f.pk,
        "severity": f.severity,
        "category": f.category,
        "category_label": category_label(f.category),
        "stage": f.stage,
        "status": f.status,
        "parent_visible": f.parent_visible,
        "student_name": c.student.full_name,
        "class_number": profile.class_level.number if profile else None,
        "lesson_title": c.lesson.title,
        "created_at": f.created_at,
        "reviewed_by": f.reviewed_by.full_name if f.reviewed_by_id else None,
        "reviewed_at": f.reviewed_at,
        "note": f.note,
    }


SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def safety_queue(user, status: str) -> dict:
    require_safety_staff(user)
    if status not in SafetyFlag.Status.values:
        raise ApiError(400, "invalid_status", "Status must be open, reviewed or closed.")
    flags = list(
        SafetyFlag.objects.filter(status=status)
        .select_related("conversation__student__student_profile__class_level", "conversation__lesson", "reviewed_by")
        .order_by("-created_at")[:200]
    )
    flags.sort(key=lambda f: (SEVERITY_ORDER.get(f.severity, 9), -f.created_at.timestamp()))
    counts = dict(SafetyFlag.objects.values_list("status").annotate(n=Count("pk")))
    return {
        "status": status,
        "counts": {s: counts.get(s, 0) for s in SafetyFlag.Status.values},
        "flags": [_flag_row(f) for f in flags],
    }


def _flag(flag_id):
    f = (
        SafetyFlag.objects.select_related(
            "conversation__student__student_profile__class_level", "conversation__lesson", "reviewed_by"
        )
        .filter(pk=flag_id)
        .first()
    )
    if not f:
        raise ApiError(404, "not_found", "Flag not found.")
    return f


def _detail(f) -> dict:
    return {**_flag_row(f), "messages": _messages(f.conversation)}


def flag_detail(user, flag_id, ip=None) -> dict:
    require_safety_staff(user)
    f = _flag(flag_id)
    audit.record(user, "tutor.flagged_chat_viewed", f, ip=ip)
    return _detail(f)


@transaction.atomic
def update_flag(user, flag_id, status: str, note: str, ip=None) -> dict:
    require_safety_staff(user)
    if status not in (SafetyFlag.Status.REVIEWED, SafetyFlag.Status.CLOSED):
        raise ApiError(400, "invalid_status", "A flag can be marked reviewed or closed.")
    f = SafetyFlag.objects.select_for_update().filter(pk=flag_id).first()
    if not f:
        raise ApiError(404, "not_found", "Flag not found.")
    note = note.strip()
    if status == SafetyFlag.Status.CLOSED and not (note or f.note):
        raise ApiError(400, "note_required", "Write what was done before closing a flag.")
    before = {"status": f.status, "note": f.note}
    now = timezone.now()
    f.status = status
    if note:
        f.note = note
    if not f.reviewed_at:
        f.reviewed_by, f.reviewed_at = user, now
    f.closed_at = now if status == SafetyFlag.Status.CLOSED else None
    f.save()
    audit.record(user, "tutor.flag_updated", f, before=before, after={"status": f.status, "note": f.note}, ip=ip)
    return _detail(_flag(f.pk))
