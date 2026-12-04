"""A child's data on request (P8; M5, D13, D40; D69).

export     everything TUTOR holds about the child, as JSON for the parent: profile, consents, courses, progress,
           quizzes, skills, live-class attendance, weekly notes, and tutor topics with flagged chats in full (the
           same tutor view as the parent's page, D13). Audited.
delete     the parent asks: consent is withdrawn at once (the account pauses) and the data is deleted 30 days later
           unless consent is restored; "delete now" skips the wait. Children never approved by a parent are
           deleted 30 days after signing up. `purge_children` runs the deletions daily.
what stays a tombstone account with no name, contact or password (so receipts and the audit trail still point
           somewhere), the consent records (proof of what was agreed), paid orders and their requests (money
           records), and the audit log. Everything else about the child is deleted.
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.core.errors import ApiError
from apps.operations import audit

from .models import ApprovalRequest, ConsentRecord, GuardianLink, StudentProfile, VerificationCode
from .services import child_of_parent, withdraw_consent

GRACE_DAYS = 30


def deletes_on(child):
    """When a paused or never-approved child's data will be deleted, or None."""
    profile = getattr(child, "student_profile", None)
    if profile is None:
        return None
    if profile.status == StudentProfile.Status.PAUSED:
        last = (
            ConsentRecord.objects.filter(guardian_link__student=child, withdrawn_at__isnull=False)
            .order_by("-withdrawn_at")
            .values_list("withdrawn_at", flat=True)
            .first()
        )
        return timezone.localtime(last + timedelta(days=GRACE_DAYS)).date() if last else None
    if profile.status == StudentProfile.Status.AWAITING_CONSENT:
        return timezone.localtime(profile.awaiting_since + timedelta(days=GRACE_DAYS)).date()
    return None


# ---------- export ----------


def export_child(parent, child_id, ip=None) -> dict:
    from apps.assessment.models import Attempt
    from apps.batches.services import attendance_record
    from apps.commerce.models import Entitlement, Order
    from apps.learning.models import LessonProgress, MasteryState, WeeklyReport
    from apps.tutor.oversight import child_tutor

    child = child_of_parent(parent, child_id)
    p = child.student_profile
    links = GuardianLink.objects.filter(student=child).select_related("parent")
    data = {
        "exported_at": timezone.now().isoformat(),
        "about": "Everything TUTOR holds about this child. Ordinary tutor chats are summarised as topics (D13).",
        "child": {
            "full_name": child.full_name,
            "email": child.email,
            "mobile": child.mobile,
            "joined": child.date_joined.isoformat(),
            "class": p.class_level.number,
            "board": p.board.code,
            "city": p.city,
            "school": p.school_name,
            "status": p.status,
        },
        "guardians": [
            {
                "name": g.parent.full_name,
                "relationship": g.relationship,
                "since": g.created_at.isoformat(),
                "ended": g.ended_at.isoformat() if g.ended_at else None,
            }
            for g in links
        ],
        "consents": [
            {
                "version": c.consent_text.version,
                "given": c.given_at.isoformat(),
                "withdrawn": c.withdrawn_at.isoformat() if c.withdrawn_at else None,
            }
            for c in ConsentRecord.objects.filter(guardian_link__student=child).select_related("consent_text")
        ],
        "enrolments": [
            {
                "type": e.product_type,
                "id": str(e.product_id),
                "source": e.source,
                "from": e.starts_at.isoformat(),
                "until": e.ends_at.isoformat() if e.ends_at else None,
                "revoked": e.revoked_at.isoformat() if e.revoked_at else None,
            }
            for e in Entitlement.objects.filter(student=child)
        ],
        "orders": [
            {
                "number": o.number,
                "for": o.request.title,
                "amount_paise": o.amount_paise,
                "status": o.status,
                "paid": o.paid_at.isoformat(),
            }
            for o in Order.objects.filter(student=child).select_related("request")
        ],
        "lessons": [
            {
                "lesson": lp.lesson.title,
                "status": lp.status,
                "opened": lp.first_opened_at.isoformat(),
                "finished": lp.finished_at.isoformat() if lp.finished_at else None,
            }
            for lp in LessonProgress.objects.filter(student=child).select_related("lesson")
        ],
        "quizzes": [
            {
                "lesson": a.lesson.title if a.lesson_id else a.kind,
                "score": a.score,
                "out_of": a.max_score,
                "submitted": a.submitted_at.isoformat() if a.submitted_at else None,
            }
            for a in Attempt.objects.filter(student=child).select_related("lesson").order_by("started_at")
        ],
        "skills": [
            {"skill": m.skill.name, "level": m.level, "answers": m.evidence_count}
            for m in MasteryState.objects.filter(student=child).select_related("skill")
        ],
        "live_classes": attendance_record(child),
        "weekly_notes": [
            {"from": r.period_start.isoformat(), "to": r.period_end.isoformat(), "facts": r.facts, "note": r.text}
            for r in WeeklyReport.objects.filter(student=child)
        ],
        "tutor": child_tutor(parent, child, ip=ip),
    }
    audit.record(parent, "child.data_exported", child, ip=ip)
    return data


# ---------- deletion ----------


@transaction.atomic
def request_deletion(parent, child_id, confirm: str, now: bool = False, ip=None) -> dict:
    child = child_of_parent(parent, child_id)
    first = (child.full_name.split(" ")[0] or child.full_name).strip().lower()
    if confirm.strip().lower() != first:
        raise ApiError(400, "validation_error", "Type your child's first name to confirm.", {"confirm": "mismatch"})
    profile = child.student_profile
    if profile.status == StudentProfile.Status.ACTIVE:
        withdraw_consent(parent, child_id, ip=ip)
        profile.refresh_from_db()
    audit.record(parent, "child.deletion_requested", child, after={"now": now}, ip=ip)
    if now:
        purge_child(child)
        return {"deleted": True, "deletes_on": None}
    return {"deleted": False, "deletes_on": deletes_on(child)}


@transaction.atomic
def purge_child(child):
    """Delete the child's personal data and learning history; keep a nameless tombstone (see the module note)."""
    from apps.assessment.models import Attempt
    from apps.batches.models import Attendance
    from apps.commerce.models import EnrolmentRequest, Entitlement
    from apps.discovery.models import ExploratoryResult, Warmup
    from apps.learning.models import CourseCompletion, LessonProgress, MasteryEvent, MasteryState, WeeklyReport
    from apps.tutor.models import TutorConversation, UsageCounter

    contacts = [c for c in (child.email, child.mobile) if c]
    for model in (
        TutorConversation,
        UsageCounter,
        WeeklyReport,
        Attendance,
        MasteryEvent,
        MasteryState,
        CourseCompletion,
        LessonProgress,
        Attempt,
        Warmup,
        ExploratoryResult,
        Entitlement,
    ):
        model.objects.filter(student=child).delete()
    EnrolmentRequest.objects.filter(student=child, order__isnull=True).delete()  # paid ones stay with their receipt
    ApprovalRequest.objects.filter(student=child).delete()
    VerificationCode.objects.filter(destination__in=contacts).delete()
    GuardianLink.objects.filter(student=child, ended_at__isnull=True).update(ended_at=timezone.now())
    StudentProfile.objects.filter(user=child).update(status=StudentProfile.Status.DELETED, city="", school_name="")
    child.full_name = "Deleted student"
    child.email = f"deleted-{child.pk}@deleted.invalid"  # an account needs a contact; this one identifies no one
    child.mobile = None
    child.email_verified_at = child.mobile_verified_at = None
    child.is_active = False
    child.deleted_at = timezone.now()
    child.set_unusable_password()
    child.save()
    audit.record(None, "child.data_deleted", child)


def due_for_deletion(today=None):
    today = today or timezone.localdate()
    due = []
    for profile in StudentProfile.objects.filter(
        status__in=[StudentProfile.Status.PAUSED, StudentProfile.Status.AWAITING_CONSENT]
    ).select_related("user"):
        when = deletes_on(profile.user)
        if when is not None and when <= today:
            due.append(profile.user)
    return due


def purge_due(dry_run=False) -> int:
    due = due_for_deletion()
    if not dry_run:
        for child in due:
            purge_child(child)
    return len(due)
