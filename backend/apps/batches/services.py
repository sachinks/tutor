"""Live batches (S8, S11, T6, A5, P6; D67). Every rule lives here; the API only translates.

who sees a batch   published and not finished; matched to the student's class; centre batches only for students
                   in the centre's city (C5)
enrolment          the usual request → parent → demo checkout (D58); the entitlement ends with the batch (C7)
                   and includes the batch's recorded course while it runs; seats are checked when asking and
                   again when paying
meeting links      only for enrolled students and the batch's teacher
teacher            sees names and classes only (T6), marks attendance for sessions that have started, and sees
                   which of the course's skills the class finds hard
"""

from collections import Counter
from datetime import datetime, time, timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.models import RoleGrant, User
from apps.accounts.permissions import is_super_admin
from apps.catalogue.models import PublishStatus
from apps.commerce.models import Entitlement
from apps.core.errors import ApiError
from apps.operations import audit

from .models import Attendance, Batch, Session

UPCOMING_DAYS = 14
MARK_EARLY = timedelta(minutes=15)  # attendance can be taken from just before the start


# ---------- enrolment ----------


def end_of(batch) -> datetime:
    """Entitlements end at midnight IST after the last day."""
    return timezone.make_aware(datetime.combine(batch.ends_on + timedelta(days=1), time.min))


def _running():
    now = timezone.now()
    return Entitlement.objects.filter(revoked_at__isnull=True, starts_at__lte=now).filter(
        Q(ends_at__isnull=True) | Q(ends_at__gt=now)
    )


def roster_ids(batch) -> list:
    return list(
        _running().filter(product_type="batch", product_id=batch.pk).values_list("student_id", flat=True).distinct()
    )


def seats_left(batch) -> int:
    return max(0, batch.seats - len(roster_ids(batch)))


def is_enrolled(user, batch) -> bool:
    return (
        user.is_authenticated
        and Entitlement.active_for(user).filter(product_type="batch", product_id=batch.pk).exists()
    )


def require_seat(batch):
    if seats_left(batch) <= 0:
        raise ApiError(409, "batch_full", "This batch is full.")


# ---------- families ----------


def _visible(user):
    today = timezone.localdate()
    qs = Batch.objects.filter(status=PublishStatus.PUBLISHED, ends_on__gte=today).select_related(
        "course__class_level", "course__subject", "centre", "teacher__teacher_profile"
    )
    profile = getattr(user, "student_profile", None) if user.is_authenticated else None
    if profile is not None:
        qs = qs.filter(Q(course__class_level__isnull=True) | Q(course__class_level=profile.class_level))
        qs = qs.filter(Q(mode=Batch.Mode.ONLINE) | Q(centre__city__iexact=profile.city))  # C5
    return qs


def _teacher(batch) -> dict:
    profile = getattr(batch.teacher, "teacher_profile", None)
    return {
        "name": profile.display_name if profile else batch.teacher.full_name,
        "bio": profile.short_bio if profile else "",
    }


def _summary(batch, user) -> dict:
    return {
        "id": batch.pk,
        "slug": batch.slug,
        "title": batch.title,
        "course_title": batch.course.title,
        "course_slug": batch.course.slug,
        "class_number": batch.course.class_level.number if batch.course.class_level_id else None,
        "mode": batch.mode,
        "city": batch.centre.city if batch.centre_id else None,
        "centre": batch.centre.name if batch.centre_id else None,
        "schedule": batch.schedule,
        "starts_on": batch.starts_on,
        "ends_on": batch.ends_on,
        "price_paise": batch.price_paise,
        "seats": batch.seats,
        "seats_left": seats_left(batch),
        "teacher": _teacher(batch),
        "enrolled": is_enrolled(user, batch),
    }


def list_batches(user) -> list[dict]:
    return [_summary(b, user) for b in _visible(user)]


def _session_out(session, show_link: bool) -> dict:
    return {
        "id": session.pk,
        "batch_title": session.batch.title,
        "batch_slug": session.batch.slug,
        "starts_at": session.starts_at,
        "duration_minutes": session.duration_minutes,
        "status": session.status,
        "topic": session.lesson.title if session.lesson_id else None,
        "meeting_url": session.meeting_url if show_link and session.meeting_url else None,
        "room": session.room or None,
        "centre": session.batch.centre.name if session.batch.centre_id else None,
    }


def batch_detail(user, slug) -> dict:
    batch = _visible(user).filter(slug=slug).first()
    if batch is None:
        raise ApiError(404, "not_found", "Batch not found.")
    enrolled = is_enrolled(user, batch)
    now = timezone.now()
    upcoming = (
        batch.sessions.filter(starts_at__gte=now - timedelta(hours=2))
        .exclude(status=Session.Status.CANCELLED)
        .select_related("lesson", "batch__centre")[:6]
    )
    out = _summary(batch, user)
    out.update(
        {
            "summary": batch.course.summary,
            "address": batch.centre.address if batch.centre_id else None,
            "upcoming": [_session_out(s, enrolled) for s in upcoming],
            "sessions_total": batch.sessions.exclude(status=Session.Status.CANCELLED).count(),
            "my_attendance": attendance_summary(user, batch) if enrolled else None,
        }
    )
    return out


def my_sessions(student) -> list[dict]:
    """Upcoming classes in the student's running batches (S8 Today), with the meeting link."""
    batch_ids = Entitlement.active_for(student).filter(product_type="batch").values_list("product_id", flat=True)
    now = timezone.now()
    sessions = (
        Session.objects.filter(
            batch_id__in=list(batch_ids),
            starts_at__gte=now - timedelta(hours=1),
            starts_at__lte=now + timedelta(days=UPCOMING_DAYS),
        )
        .exclude(status=Session.Status.CANCELLED)
        .select_related("batch__centre", "lesson")[:10]
    )
    return [_session_out(s, True) for s in sessions]


def attendance_summary(student, batch) -> dict:
    marks = Attendance.objects.filter(student=student, session__batch=batch)
    counts = Counter(marks.values_list("status", flat=True))
    held = batch.sessions.filter(status=Session.Status.DONE).count()
    return {
        "held": held,
        "present": counts.get(Attendance.Status.PRESENT, 0),
        "late": counts.get(Attendance.Status.LATE, 0),
        "absent": counts.get(Attendance.Status.ABSENT, 0),
    }


def attendance_record(student) -> list[dict]:
    """Per batch the student is or was in (S11, P6)."""
    batch_ids = (
        Entitlement.objects.filter(student=student, product_type="batch", revoked_at__isnull=True)
        .values_list("product_id", flat=True)
        .distinct()
    )
    out = []
    for batch in Batch.objects.filter(pk__in=list(batch_ids)).select_related("course"):
        recent = (
            Attendance.objects.filter(student=student, session__batch=batch)
            .select_related("session")
            .order_by("-session__starts_at")[:5]
        )
        out.append(
            {
                "batch_title": batch.title,
                "batch_slug": batch.slug,
                **attendance_summary(student, batch),
                "recent": [{"starts_at": a.session.starts_at, "status": a.status} for a in recent],
            }
        )
    return out


# ---------- teachers (T6) ----------


def _staff_can_see_all(user) -> bool:
    return (
        is_super_admin(user)
        or RoleGrant.objects.filter(user=user, role=RoleGrant.Role.OPERATIONS, revoked_at__isnull=True).exists()
    )


def teacher_batches(user) -> list[dict]:
    qs = Batch.objects.select_related("course__class_level", "centre", "teacher__teacher_profile")
    if not _staff_can_see_all(user):
        is_teacher = RoleGrant.objects.filter(
            user=user, role=RoleGrant.Role.BATCH_TEACHER, revoked_at__isnull=True
        ).exists()
        if not is_teacher and not qs.filter(teacher=user).exists():
            raise ApiError(403, "forbidden", "This is for batch teachers.")
        qs = qs.filter(teacher=user)
    now = timezone.now()
    out = []
    for batch in qs.exclude(status=PublishStatus.DRAFT).annotate(
        held=Count("sessions", filter=Q(sessions__status=Session.Status.DONE))
    ):
        nxt = (
            batch.sessions.filter(starts_at__gte=now - timedelta(hours=1))
            .exclude(status=Session.Status.CANCELLED)
            .first()
        )
        out.append(
            {
                **_summary(batch, user),
                "students": len(roster_ids(batch)),
                "held": batch.held,
                "next_session": _session_out(nxt, True) if nxt else None,
            }
        )
    return out


def _batch_for_teacher(user, batch_id) -> Batch:
    batch = (
        Batch.objects.select_related("course__class_level", "centre", "teacher__teacher_profile")
        .filter(pk=batch_id)
        .first()
    )
    if batch is None or not (batch.teacher_id == user.pk or _staff_can_see_all(user)):
        raise ApiError(404, "not_found", "Batch not found.")
    return batch


def class_skills(batch, students) -> list[dict]:
    from apps.catalogue.models import Skill
    from apps.learning.models import MasteryState

    skills = Skill.objects.filter(lesson_links__lesson__module__course=batch.course).distinct()
    states = MasteryState.objects.filter(student__in=students, skill__in=skills).values("skill_id", "level")
    by_skill: dict = {}
    for s in states:
        by_skill.setdefault(s["skill_id"], Counter())[s["level"]] += 1
    out = []
    for skill in skills:
        c = by_skill.get(skill.pk, Counter())
        out.append(
            {
                "code": skill.code,
                "name": skill.name,
                "weak": c.get("weak", 0),
                "developing": c.get("developing", 0),
                "mastered": c.get("mastered", 0),
            }
        )
    out.sort(key=lambda s: (-s["weak"], -s["developing"], s["name"]))
    return out


def teacher_batch(user, batch_id) -> dict:
    batch = _batch_for_teacher(user, batch_id)
    ids = roster_ids(batch)
    students = User.objects.filter(pk__in=ids).select_related("student_profile__class_level").order_by("full_name")
    marks = Counter(
        Attendance.objects.filter(session__batch=batch, status__in=["present", "late"]).values_list(
            "student_id", flat=True
        )
    )
    held = batch.sessions.filter(status=Session.Status.DONE).count()
    sessions = (
        batch.sessions.select_related("lesson", "batch__centre")
        .annotate(
            marked=Count("attendance"), came=Count("attendance", filter=Q(attendance__status__in=["present", "late"]))
        )
        .order_by("starts_at")
    )
    return {
        **_summary(batch, user),
        "roster": [  # names and classes only (T6)
            {
                "id": s.pk,
                "full_name": s.full_name,
                "class_number": s.student_profile.class_level.number if hasattr(s, "student_profile") else None,
                "attended": marks.get(s.pk, 0),
            }
            for s in students
        ],
        "held": held,
        "sessions": [{**_session_out(s, True), "marked": s.marked, "came": s.came} for s in sessions],
        "skills": class_skills(batch, ids)[:8],
    }


def session_attendance(user, session_id) -> dict:
    session = Session.objects.select_related("batch", "lesson", "batch__centre").filter(pk=session_id).first()
    if session is None:
        raise ApiError(404, "not_found", "Session not found.")
    batch = _batch_for_teacher(user, session.batch_id)
    marks = dict(Attendance.objects.filter(session=session).values_list("student_id", "status"))
    students = User.objects.filter(pk__in=roster_ids(batch)).order_by("full_name")
    return {
        "session": _session_out(session, True),
        "can_mark": session.status != Session.Status.CANCELLED and session.starts_at <= timezone.now() + MARK_EARLY,
        "students": [{"id": s.pk, "full_name": s.full_name, "status": marks.get(s.pk)} for s in students],
    }


@transaction.atomic
def mark_attendance(user, session_id, marks: list[dict], ip=None) -> dict:
    session = Session.objects.select_for_update().select_related("batch").filter(pk=session_id).first()
    if session is None:
        raise ApiError(404, "not_found", "Session not found.")
    batch = _batch_for_teacher(user, session.batch_id)
    if session.status == Session.Status.CANCELLED:
        raise ApiError(409, "conflict", "This session was cancelled.")
    if session.starts_at > timezone.now() + MARK_EARLY:
        raise ApiError(409, "too_early", "Attendance opens when the session starts.")
    roster = set(roster_ids(batch))
    for mark in marks:
        if mark["student_id"] not in roster:
            raise ApiError(400, "validation_error", "Only students in this batch can be marked.")
    for mark in marks:
        Attendance.objects.update_or_create(
            session=session, student_id=mark["student_id"], defaults={"status": mark["status"], "marked_by": user}
        )
    if session.status != Session.Status.DONE:
        session.status = Session.Status.DONE
        session.save(update_fields=["status"])
    audit.record(user, "batch.attendance_marked", session, after={"marked": len(marks)}, ip=ip)
    return session_attendance(user, session.pk)
