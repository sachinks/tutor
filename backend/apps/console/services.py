"""The admin console (A1 home, A10 dashboard; D63): numbers and queues, read-only, computed from live tables.

Who sees what:
    super admin   everything
    operations    everything (money included): they run payments, support and safety
    curriculum lead  learning and content numbers and the content queue; no money
Days are IST (TIME_ZONE), like the student's streak (C14).
"""

from datetime import datetime, time, timedelta

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.accounts.models import RoleGrant, StudentProfile, User
from apps.accounts.permissions import is_super_admin
from apps.applications.models import TeacherApplication
from apps.assessment.models import Attempt
from apps.catalogue.models import Course
from apps.commerce.models import EnrolmentRequest, Entitlement, Order
from apps.content.models import ContentVersion
from apps.core.errors import ApiError
from apps.learning.models import LessonProgress, MasteryState
from apps.tutor.models import SafetyFlag, TutorMessage

Role = RoleGrant.Role
CONSOLE_ROLES = {Role.SUPER_ADMIN, Role.OPERATIONS, Role.CURRICULUM_LEAD}
DAYS = 14


def console_roles(user) -> list[str]:
    roles = set(
        RoleGrant.objects.filter(user=user, revoked_at__isnull=True, role__in=CONSOLE_ROLES).values_list(
            "role", flat=True
        )
    )
    if is_super_admin(user):
        roles.add(Role.SUPER_ADMIN)
    return sorted(roles)


def require_console_user(user) -> list[str]:
    roles = console_roles(user)
    if not roles:
        raise ApiError(403, "forbidden", "The console is for admins, operations and curriculum leads.")
    return roles


def _day_series(qs, field, start, days, distinct=None):
    """Counts per IST day for the last ``days`` days, zero-filled."""
    agg = Count(distinct, distinct=True) if distinct else Count("pk")
    rows = qs.filter(**{f"{field}__gte": start}).annotate(day=TruncDate(field)).values("day").annotate(n=agg)
    by_day = {r["day"]: r["n"] for r in rows}
    first = timezone.localdate() - timedelta(days=days - 1)
    return [by_day.get(first + timedelta(days=i), 0) for i in range(days)]


def home(user) -> dict:
    roles = require_console_user(user)
    money = bool({Role.SUPER_ADMIN, Role.OPERATIONS} & set(roles))
    now = timezone.now()
    week = now - timedelta(days=7)
    month = now - timedelta(days=30)
    first_day = timezone.localdate() - timedelta(days=DAYS - 1)
    series_start = timezone.make_aware(datetime.combine(first_day, time.min))

    students = StudentProfile.objects.exclude(status=StudentProfile.Status.DELETED)
    by_status = dict(students.values_list("status").annotate(n=Count("pk")))
    finished = LessonProgress.objects.filter(finished_at__isnull=False)
    quizzes = Attempt.objects.filter(submitted_at__isnull=False)
    student_turns = TutorMessage.objects.filter(role=TutorMessage.Role.STUDENT)
    tutor_replies = TutorMessage.objects.filter(role=TutorMessage.Role.TUTOR, created_at__gte=week)

    learners_week = (
        set(finished.filter(finished_at__gte=week).values_list("student_id", flat=True))
        | set(quizzes.filter(submitted_at__gte=week).values_list("student_id", flat=True))
        | set(student_turns.filter(created_at__gte=week).values_list("conversation__student_id", flat=True))
    )

    numbers = {
        "students_active": by_status.get(StudentProfile.Status.ACTIVE, 0),
        "students_awaiting": by_status.get(StudentProfile.Status.AWAITING_CONSENT, 0),
        "students_paused": by_status.get(StudentProfile.Status.PAUSED, 0),
        "parents": User.objects.filter(account_type="parent", deleted_at__isnull=True).count(),
        "signups_7d": students.filter(user__date_joined__gte=week).count(),
        "learners_7d": len(learners_week),
        "lessons_finished_7d": finished.filter(finished_at__gte=week).count(),
        "quizzes_7d": quizzes.filter(submitted_at__gte=week).count(),
        "tutor_questions_7d": student_turns.filter(created_at__gte=week).count(),
        "enrolments": Entitlement.objects.filter(revoked_at__isnull=True).count(),
        "revenue_30d_paise": None,
        "paid_orders_30d": None,
    }
    if money:
        paid = Order.objects.filter(paid_at__gte=month, status=Order.Status.PAID)
        numbers["revenue_30d_paise"] = paid.aggregate(s=Sum("amount_paise"))["s"] or 0
        numbers["paid_orders_30d"] = paid.count()

    in_review = ContentVersion.objects.filter(status=ContentVersion.Status.IN_REVIEW).count()
    approved = ContentVersion.objects.filter(status=ContentVersion.Status.APPROVED).count()
    serious = Q(severity__in=[SafetyFlag.Severity.HIGH, SafetyFlag.Severity.CRITICAL])
    open_flags = SafetyFlag.objects.filter(status=SafetyFlag.Status.OPEN)
    queues = [
        {"key": "content_review", "label": "Lesson versions waiting for review", "count": in_review, "href": "/studio"},
        {
            "key": "content_publish",
            "label": "Approved versions waiting to publish",
            "count": approved,
            "href": "/studio",
        },
        {
            "key": "safety",
            "label": "Open safety flags (high or critical)",
            "count": open_flags.filter(serious).count(),
            "href": "/console/safety",
        },
        {
            "key": "applications",
            "label": "Teacher applications to review",
            "count": TeacherApplication.objects.filter(status=TeacherApplication.Status.SUBMITTED).count(),
            "href": "/console/applications",
        },
        {
            "key": "consent",
            "label": "Students waiting more than 3 days for a parent",
            "count": students.filter(
                status=StudentProfile.Status.AWAITING_CONSENT, user__date_joined__lt=now - timedelta(days=3)
            ).count(),
            "href": None,
        },
        {
            "key": "enrolment_requests",
            "label": "Course requests waiting for a parent",
            "count": EnrolmentRequest.objects.filter(status=EnrolmentRequest.Status.PENDING).count(),
            "href": None,
        },
    ]
    if Role.SUPER_ADMIN not in roles and Role.OPERATIONS not in roles:  # a lead: content only
        queues = [q for q in queues if q["key"].startswith("content")]
    if Role.SUPER_ADMIN not in roles and Role.CURRICULUM_LEAD not in roles:  # operations can't publish
        queues = [q for q in queues if not q["key"].startswith("content")]

    activity = {
        "days": [(first_day + timedelta(days=i)).isoformat() for i in range(DAYS)],
        "lessons_finished": _day_series(finished, "finished_at", series_start, DAYS),
        "quizzes": _day_series(quizzes, "submitted_at", series_start, DAYS),
        "tutor_questions": _day_series(student_turns, "created_at", series_start, DAYS),
        "learners": _day_series(finished, "finished_at", series_start, DAYS, distinct="student"),
    }

    enrolled = dict(
        Entitlement.objects.filter(revoked_at__isnull=True, product_type="course")
        .values_list("product_id")
        .annotate(n=Count("pk"))
    )
    finished_week = dict(
        finished.filter(finished_at__gte=week).values_list("lesson__module__course_id").annotate(n=Count("pk"))
    )
    courses = [
        {
            "slug": c.slug,
            "title": c.title,
            "enrolled": enrolled.get(c.id, 0),
            "lessons_finished_7d": finished_week.get(c.id, 0),
        }
        for c in Course.objects.filter(status="published")
    ]
    courses.sort(key=lambda c: (-c["enrolled"], c["title"]))

    mastery = dict(MasteryState.objects.values_list("level").annotate(n=Count("pk")))
    replies = tutor_replies.aggregate(
        n=Count("pk"),
        blocked=Count("pk", filter=Q(blocked=True)),
        replaced=Count("pk", filter=Q(replaced=True)),
        off_topic=Count("pk", filter=Q(off_topic=True)),
        latency=Avg("latency_ms"),
        tokens=Sum("prompt_tokens"),
        reply_tokens=Sum("reply_tokens"),
    )
    tutor = {
        "replies_7d": replies["n"],
        "blocked_7d": replies["blocked"],
        "replaced_7d": replies["replaced"],
        "off_topic_7d": replies["off_topic"],
        "avg_latency_ms": round(replies["latency"]) if replies["latency"] else None,
        "tokens_7d": (replies["tokens"] or 0) + (replies["reply_tokens"] or 0),
        "flags_open": open_flags.count(),
    }
    return {
        "roles": roles,
        "numbers": numbers,
        "queues": queues,
        "activity": activity,
        "courses": courses[:8],
        "mastery": {
            "mastered": mastery.get(MasteryState.Level.MASTERED, 0),
            "developing": mastery.get(MasteryState.Level.DEVELOPING, 0),
            "weak": mastery.get(MasteryState.Level.WEAK, 0),
        },
        "tutor": tutor,
        "generated_at": now,
    }
