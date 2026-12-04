"""Teacher applications (T1, T2, A6; D68).

apply      sign-up and application in one step (closed with sign-up on the hosted demo, D55); the account is a
           teacher account with no roles, so it can't author or teach until approved
review     operations and super admins only; approving creates role grants scoped to subject and class, chosen
           from what the teacher asked for (a reviewer role may be added by the reviewer); turning down needs a
           note the applicant will read
tell       the applicant gets a message either way; everything is audited
"""

from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from apps.accounts import services as accounts
from apps.accounts.models import RoleGrant, TeacherProfile, User
from apps.accounts.permissions import is_super_admin
from apps.catalogue.models import ClassLevel, Subject
from apps.core import messaging
from apps.core.errors import ApiError
from apps.operations import audit

from .models import TeacherApplication

ROLE_LABEL = {"author": "write lessons", "reviewer": "review lessons", "batch_teacher": "teach live batches"}


def _check_choices(subjects, class_numbers):
    known = set(Subject.objects.filter(slug__in=subjects).values_list("slug", flat=True))
    if missing := [s for s in subjects if s not in known]:
        raise ApiError(400, "validation_error", "Choose subjects from the list.", {"subjects": ", ".join(missing)})
    if not set(class_numbers) <= set(ClassLevel.objects.values_list("number", flat=True)):
        raise ApiError(400, "validation_error", "Choose classes 6 to 12.", {"class_numbers": "6–12"})


@transaction.atomic
def signup_teacher(data, ip=None):
    accounts.require_signup_open()
    email, mobile = accounts._clean_own_contacts(data.email, data.mobile)
    accounts._check_password(data.password, data.full_name, email)
    subjects = list(dict.fromkeys(data.subjects))
    classes = sorted(set(data.class_numbers))
    _check_choices(subjects, classes)
    user = User.objects.create_user(
        email=email, mobile=mobile, password=data.password, full_name=data.full_name.strip(), account_type="teacher"
    )
    TeacherProfile.objects.create(
        user=user, display_name=user.full_name, qualifications=data.qualifications, experience=data.experience
    )
    application = TeacherApplication.objects.create(
        user=user,
        subjects=subjects,
        class_numbers=classes,
        boards=list(dict.fromkeys(data.boards)),
        roles=list(dict.fromkeys(data.roles)),
        mode=data.mode,
        city=data.city,
        qualifications=data.qualifications,
        experience=data.experience,
        sample=data.sample,
    )
    audit.record(user, "teacher.applied", application, ip=ip)
    accounts._send_own_verification(user)
    return user


def _subject_names(slugs):
    names = dict(Subject.objects.filter(slug__in=slugs).values_list("slug", "name"))
    return [names.get(s, s) for s in slugs]


def application_out(a) -> dict:
    return {
        "id": a.pk,
        "full_name": a.user.full_name,
        "contact": a.user.mobile or a.user.email or "",
        "subjects": a.subjects,
        "subject_names": _subject_names(a.subjects),
        "class_numbers": a.class_numbers,
        "boards": a.boards,
        "roles": a.roles,
        "mode": a.mode,
        "city": a.city,
        "qualifications": a.qualifications,
        "experience": a.experience,
        "sample": a.sample,
        "status": a.status,
        "note": a.note,
        "granted": a.granted,
        "decided_by": a.decided_by.full_name if a.decided_by_id else None,
        "decided_at": a.decided_at,
        "created_at": a.created_at,
    }


def my_application(user) -> dict:
    a = TeacherApplication.objects.select_related("user", "decided_by").filter(user=user).first()
    if a is None:
        raise ApiError(404, "not_found", "No application.")
    out = application_out(a)
    out["contact"] = ""  # the applicant knows their own contact; staff names stay private to staff
    out["decided_by"] = None
    return out


# ---------- operations (A6) ----------


def require_reviewer(user):
    if not (
        is_super_admin(user)
        or RoleGrant.objects.filter(user=user, role=RoleGrant.Role.OPERATIONS, revoked_at__isnull=True).exists()
    ):
        raise ApiError(403, "forbidden", "Applications are reviewed by operations.")


def list_applications(user, status: str) -> dict:
    require_reviewer(user)
    if status not in TeacherApplication.Status.values:
        raise ApiError(400, "invalid_status", "Status must be submitted, approved or rejected.")
    qs = TeacherApplication.objects.select_related("user", "decided_by").filter(status=status)
    counts = dict(TeacherApplication.objects.values_list("status").annotate(n=Count("pk")))
    return {
        "status": status,
        "counts": {s: counts.get(s, 0) for s in TeacherApplication.Status.values},
        "applications": [application_out(a) for a in qs[:200]],
    }


@transaction.atomic
def decide(user, application_id, decision: str, note: str, grants: list[dict], ip=None) -> dict:
    require_reviewer(user)
    a = TeacherApplication.objects.select_for_update().select_related("user").filter(pk=application_id).first()
    if a is None:
        raise ApiError(404, "not_found", "Application not found.")
    if a.status != TeacherApplication.Status.SUBMITTED:
        raise ApiError(409, "conflict", "This application was already decided.")
    note = note.strip()
    applicant = a.user
    if decision == "reject":
        if not note:
            raise ApiError(400, "note_required", "Tell the applicant why, kindly.")
        a.status = TeacherApplication.Status.REJECTED
    else:
        if not grants:
            raise ApiError(400, "validation_error", "Choose at least one role to grant.", {"grants": "required"})
        subjects = {s.slug: s for s in Subject.objects.filter(slug__in=a.subjects)}
        classes = {c.number: c for c in ClassLevel.objects.filter(number__in=a.class_numbers)}
        clean = []
        for g in grants:
            if g["subject"] not in subjects or (g["class_number"] is not None and g["class_number"] not in classes):
                raise ApiError(400, "validation_error", "Grant only the subjects and classes applied for.")
            if g["role"] != "reviewer" and g["role"] not in a.roles:
                raise ApiError(400, "validation_error", "Grant only the roles applied for (or reviewer).")
            RoleGrant.objects.get_or_create(
                user=applicant,
                role=g["role"],
                subject=subjects[g["subject"]],
                class_level=classes.get(g["class_number"]) if g["class_number"] is not None else None,
                revoked_at=None,
                defaults={"granted_by": user},
            )
            clean.append({"role": g["role"], "subject": g["subject"], "class_number": g["class_number"]})
        a.status = TeacherApplication.Status.APPROVED
        a.granted = clean
    a.note, a.decided_by, a.decided_at = note, user, timezone.now()
    a.save()
    audit.record(user, f"teacher.application_{a.status}", a, after={"granted": a.granted, "note": note}, ip=ip)
    contact = applicant.mobile or applicant.email
    if contact:
        text = (
            "Welcome to TUTOR! Your application is approved. Log in to start."
            if a.status == TeacherApplication.Status.APPROVED
            else "Thank you for applying to teach with TUTOR. Log in to read our reply."
        )
        messaging.send("email" if "@" in contact else "sms", contact, text)
    return application_out(a)
