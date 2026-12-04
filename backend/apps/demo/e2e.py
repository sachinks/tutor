"""Accounts for the web app's end-to-end tests (web/e2e, Playwright): reset to a known state before each test.

Only reachable through POST /api/v1/dev/e2e/reset, which exists only when DEBUG and TUTOR_DEV_TOOLS are on (local
development and the CI e2e job), never on the hosted demo or in production. The accounts are separate from the demo
people, so running the tests never changes what testers see, and each test starts from zero history.

    e2e-enrolled@test.tutor  active Class 8 student, enrolled in AI Foundations (lessons, quiz, AI tutor)
    e2e-free@test.tutor      active Class 8 student, nothing bought (free lessons only, no tutor)
    e2e-waiting@test.tutor   waiting for parent approval (blocked from learning)

    e2e-parent@test.tutor    the students' parent (sees the tutor topics and flagged chats, D64)

    e2e-author / e2e-reviewer / e2e-lead @test.tutor  content studio roles for Physics Class 11 only, a course no
    demo teacher works on; reset discards their unpublished versions. The studio test never publishes, so the live
    lesson testers read is untouched.
"""

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import (
    ConsentRecord,
    ConsentText,
    GuardianLink,
    ParentProfile,
    RoleGrant,
    StudentProfile,
    User,
)
from apps.assessment.models import Attempt
from apps.catalogue.models import Board, ClassLevel, Course, Subject
from apps.commerce.models import Entitlement
from apps.content.models import ContentVersion
from apps.learning.models import CourseCompletion, LessonProgress, MasteryEvent, MasteryState
from apps.tutor.models import TutorConversation, UsageCounter

# A fixed password is fine here: the accounts exist only in local and CI databases with dev tools on.
PASSWORD = "E2e-Test-Pass-2026"  # noqa: S105 - local/CI-only test accounts, see above
ACCOUNTS = {
    "enrolled": ("e2e-enrolled@test.tutor", "+919000000801", "Enid Enrolled", StudentProfile.Status.ACTIVE),
    "free": ("e2e-free@test.tutor", "+919000000802", "Fara Free", StudentProfile.Status.ACTIVE),
    "waiting": ("e2e-waiting@test.tutor", "+919000000803", "Wendy Waiting", StudentProfile.Status.AWAITING_CONSENT),
}
ENROLLED_COURSE = "ai-foundations"
PARENT = ("e2e-parent@test.tutor", "+919000000810", "Paro Parent")
STUDIO_SUBJECT, STUDIO_CLASS = "physics", 11
TEACHERS = {
    "author": ("e2e-author@test.tutor", "+919000000811", "Arun Author", "teacher", RoleGrant.Role.AUTHOR),
    "reviewer": ("e2e-reviewer@test.tutor", "+919000000812", "Rhea Reviewer", "teacher", RoleGrant.Role.REVIEWER),
    "lead": ("e2e-lead@test.tutor", "+919000000813", "Leela Lead", "staff", RoleGrant.Role.CURRICULUM_LEAD),
    "ops": ("e2e-ops@test.tutor", "+919000000814", "Oscar Ops", "staff", RoleGrant.Role.OPERATIONS),
}
APPLICANT_PREFIX = "e2e-teacher-"  # applicants the e2e tests create; removed on reset


def _parent(now):
    email, mobile, name = PARENT
    user = User.objects.filter(email=email).first() or User(email=email, mobile=mobile, account_type="parent")
    user.full_name, user.mobile, user.is_active, user.deleted_at = name, mobile, True, None
    user.email_verified_at = user.mobile_verified_at = now
    if not user.check_password(PASSWORD):
        user.set_password(PASSWORD)
    user.save()
    ParentProfile.objects.get_or_create(user=user)
    return user


def _student(email, mobile, name, status, now, guardian, text):
    user = User.objects.filter(email=email).first() or User(email=email, mobile=mobile, account_type="student")
    user.full_name, user.mobile, user.is_active, user.deleted_at = name, mobile, True, None
    user.email_verified_at = user.mobile_verified_at = now
    if not user.check_password(PASSWORD):
        user.set_password(PASSWORD)
    user.save()
    profile, _ = StudentProfile.objects.update_or_create(
        user=user,
        defaults={
            "class_level": ClassLevel.objects.get(number=8),
            "board": Board.objects.get(code="CBSE"),
            "city": "Kolkata",
            "status": status,
        },
    )
    GuardianLink.objects.filter(student=user, ended_at__isnull=True).exclude(parent=guardian).update(ended_at=now)
    if status == StudentProfile.Status.ACTIVE:
        link, _ = GuardianLink.objects.get_or_create(
            parent=guardian, student=user, ended_at=None, defaults={"relationship": "guardian"}
        )
        if not link.consents.filter(withdrawn_at__isnull=True).exists():
            ConsentRecord.objects.create(guardian_link=link, consent_text=text, given_ip="127.0.0.1")
    return user


def _clear_history(user):
    Attempt.objects.filter(student=user).delete()
    MasteryEvent.objects.filter(student=user).delete()
    MasteryState.objects.filter(student=user).delete()
    LessonProgress.objects.filter(student=user).delete()
    CourseCompletion.objects.filter(student=user).delete()
    TutorConversation.objects.filter(student=user).delete()  # messages and safety flags go with it
    UsageCounter.objects.filter(student=user).delete()
    Entitlement.objects.filter(student=user).delete()


def _teacher(email, mobile, name, account_type, role, now):
    user = User.objects.filter(email=email).first() or User(email=email, mobile=mobile, account_type=account_type)
    user.full_name, user.mobile, user.is_active, user.deleted_at = name, mobile, True, None
    user.email_verified_at = user.mobile_verified_at = now
    if not user.check_password(PASSWORD):
        user.set_password(PASSWORD)
    user.save()
    scoped = role != RoleGrant.Role.OPERATIONS  # operations is never scoped
    RoleGrant.objects.get_or_create(
        user=user,
        role=role,
        subject=Subject.objects.get(slug=STUDIO_SUBJECT) if scoped else None,
        class_level=ClassLevel.objects.get(number=STUDIO_CLASS) if scoped else None,
        revoked_at=None,
    )
    return user


@transaction.atomic
def reset() -> dict:
    """Create the e2e accounts if missing and wipe their history, entitlements included. Safe to run before every
    test. Returns what the tests need to log in."""
    now = timezone.now()
    guardian = _parent(now)
    text = ConsentText.current()
    users = {}
    for key, (email, mobile, name, status) in ACCOUNTS.items():
        user = _student(email, mobile, name, status, now, guardian, text)
        _clear_history(user)
        users[key] = user
    course = Course.objects.get(slug=ENROLLED_COURSE)
    Entitlement.objects.create(
        student=users["enrolled"], product_type="course", product_id=course.id, source="admin_grant"
    )
    teachers = {key: _teacher(*TEACHERS[key], now) for key in TEACHERS}
    User.objects.filter(email__startswith=APPLICANT_PREFIX).delete()  # with their application and grants
    ContentVersion.objects.filter(author=teachers["author"]).exclude(
        status__in=[ContentVersion.Status.PUBLISHED, ContentVersion.Status.ARCHIVED]
    ).delete()
    return {
        "password": PASSWORD,
        "accounts": {key: ACCOUNTS[key][0] for key in ACCOUNTS},
        "parent": PARENT[0],
        "teachers": {key: TEACHERS[key][0] for key in TEACHERS},
    }
