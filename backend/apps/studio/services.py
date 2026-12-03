"""The content studio (T3–T5, A4; D62): authors write, reviewers check, the curriculum lead publishes.

    draft / changes_requested --author: edit, submit--> in_review
    in_review --reviewer (never the author): approve with the checklist | request changes with a comment-->
    approved --curriculum lead: publish (archives the old version, re-indexes the tutor)--> published

Every rule is here; the web app only shows what these functions allow. Roles come from RoleGrant, scoped by subject and
class (accounts.permissions), so a Maths Class 8 author can't touch Science.
"""

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import RoleGrant
from apps.accounts.permissions import is_super_admin
from apps.aiservice import client as ai
from apps.catalogue.models import Lesson
from apps.content.models import ContentVersion, ReviewComment
from apps.content.services import next_version_no, publish, published_version
from apps.core.errors import ApiError
from apps.operations import audit

Role = RoleGrant.Role
S = ContentVersion.Status
OPEN = (S.DRAFT, S.CHANGES_REQUESTED, S.IN_REVIEW, S.APPROVED)  # a lesson has at most one of these at a time
CHECKLIST = (
    "Facts are correct and match the textbook",
    "Reading level suits the class",
    "Skills are tagged correctly",
    "Nothing gives away a quiz answer",
)


def _grants(user):
    return list(
        RoleGrant.objects.filter(user=user, revoked_at__isnull=True).values("role", "subject_id", "class_level_id")
    )


def _covers(grants, role, course) -> bool:
    """Same rule as permissions.holds_role_for, on grants loaded once (no query per lesson)."""
    for g in grants:
        if g["role"] != role or (g["subject_id"] is not None and g["subject_id"] != course.subject_id):
            continue
        if course.class_level_id is None and g["class_level_id"] is not None:
            continue
        if g["class_level_id"] in (None, course.class_level_id):
            return True
    return False


def abilities(user, lesson, grants=None) -> dict[str, bool]:
    grants = _grants(user) if grants is None else grants
    course = lesson.module.course
    admin = is_super_admin(user)
    return {
        "author": admin or _covers(grants, Role.AUTHOR, course),
        "review": admin or _covers(grants, Role.REVIEWER, course) or _covers(grants, Role.CURRICULUM_LEAD, course),
        "publish": admin or _covers(grants, Role.CURRICULUM_LEAD, course),
    }


def require_studio_user(user):
    if not (
        is_super_admin(user)
        or RoleGrant.objects.filter(user=user, revoked_at__isnull=True)
        .exclude(role=Role.BATCH_TEACHER)
        .exclude(role=Role.OPERATIONS)
        .exists()
    ):
        raise ApiError(403, "forbidden", "The studio is for authors, reviewers and curriculum leads.")


def _lessons_for(user):
    grants = _grants(user)
    lessons = Lesson.objects.select_related("module__course__subject", "module__course__class_level").order_by(
        "module__course__title", "module__position", "position"
    )
    return [(lesson, can) for lesson in lessons if any((can := abilities(user, lesson, grants)).values())]


def working_version(lesson):
    return lesson.versions.filter(status__in=OPEN).select_related("author").first()


def studio_home(user):
    require_studio_user(user)
    rows = []
    for lesson, can in _lessons_for(user):
        working = working_version(lesson)
        live = published_version(lesson)
        rows.append(
            {"lesson": lesson, "can": can, "working": working, "published_no": live.version_no if live else None}
        )
    return rows


def queue(user, status):
    """Versions waiting for this user: in review (they may review, not their own) or approved (they may publish)."""
    require_studio_user(user)
    grants = _grants(user)
    out = []
    for version in ContentVersion.objects.filter(status=status, lesson__isnull=False).select_related(
        "lesson__module__course", "author"
    ):
        can = abilities(user, version.lesson, grants)
        if status == S.IN_REVIEW and can["review"] and version.author_id != user.pk:
            out.append(version)
        elif status == S.APPROVED and can["publish"]:
            out.append(version)
    return out


def get_version(user, version_id):
    require_studio_user(user)
    version = (
        ContentVersion.objects.select_related("lesson__module__course", "author", "reviewer")
        .filter(pk=version_id, lesson__isnull=False)
        .first()
    )
    if not version or not any(abilities(user, version.lesson).values()):
        raise ApiError(404, "not_found", "Version not found.")
    return version


def allowed(user, version) -> dict[str, bool]:
    can = abilities(user, version.lesson)
    mine = version.author_id == user.pk
    return {
        "edit": can["author"] and mine and version.status in (S.DRAFT, S.CHANGES_REQUESTED),
        "submit": can["author"] and mine and version.status in (S.DRAFT, S.CHANGES_REQUESTED),
        "review": can["review"] and not mine and version.status == S.IN_REVIEW,
        "publish": can["publish"] and version.status == S.APPROVED,
    }


@transaction.atomic
def start_draft(user, lesson_id):
    """A new draft from the live text; if the lesson already has a version in progress, that one comes back."""
    lesson = Lesson.objects.select_related("module__course").filter(pk=lesson_id).first()
    if not lesson or not abilities(user, lesson)["author"]:
        raise ApiError(404, "not_found", "Lesson not found.")
    # One draft at a time, even on a double click: lock just this lesson row (its default ordering joins other tables).
    list(Lesson.objects.select_for_update(of=("self",)).filter(pk=lesson.pk).order_by().only("pk"))
    existing = working_version(lesson)
    if existing:
        return existing, False
    live = published_version(lesson)
    body = live.body if live else {"sections": [{"heading": lesson.title, "blocks": [{"type": "text", "text": ""}]}]}
    version = ContentVersion.objects.create(lesson=lesson, version_no=next_version_no(lesson), body=body, author=user)
    audit.record(user, "content.draft_started", version)
    return version, True


def _clean_sections(sections):
    out = []
    for s in sections:
        heading, text = s["heading"].strip(), s["text"].strip()
        if heading or text:
            out.append({"heading": heading, "blocks": [{"type": "text", "text": text}]})
    if not out:
        raise ApiError(400, "validation_error", "A lesson needs at least one section.", {"sections": "empty"})
    return out


@transaction.atomic
def save(user, version_id, sections, ai_used: bool):
    version = ContentVersion.objects.select_for_update().get(pk=get_version(user, version_id).pk)
    if not allowed(user, version)["edit"]:
        raise ApiError(409, "conflict", "This version can't be edited now.")
    version.body = {"sections": _clean_sections(sections)}
    version.is_ai_draft = version.is_ai_draft or ai_used  # once AI helped, the label stays until publishing
    version.save(update_fields=["body", "is_ai_draft", "updated_at"])
    return version


@transaction.atomic
def submit(user, version_id):
    version = ContentVersion.objects.select_for_update().get(pk=get_version(user, version_id).pk)
    if not allowed(user, version)["submit"]:
        raise ApiError(409, "conflict", "This version can't be submitted now.")
    _clean_sections([{"heading": s.get("heading", ""), "text": _text(s)} for s in version.sections])
    version.status, version.submitted_at = S.IN_REVIEW, timezone.now()
    version.save(update_fields=["status", "submitted_at", "updated_at"])
    audit.record(user, "content.submitted", version)
    return version


@transaction.atomic
def review(user, version_id, decision: str, comment: str = "", checklist: list[bool] | None = None):
    version = ContentVersion.objects.select_for_update().get(pk=get_version(user, version_id).pk)
    if not allowed(user, version)["review"]:
        raise ApiError(409, "conflict", "You can't review this version (it isn't waiting, or it's your own).")
    if decision == "approve":
        if not checklist or len(checklist) != len(CHECKLIST) or not all(checklist):
            raise ApiError(
                400, "validation_error", "Tick every checklist item to approve.", {"checklist": "incomplete"}
            )
        version.status = S.APPROVED
    else:
        if not comment.strip():
            raise ApiError(400, "validation_error", "Say what needs to change.", {"comment": "required"})
        version.status = S.CHANGES_REQUESTED
    if comment.strip():
        ReviewComment.objects.create(version=version, author=user, text=comment.strip()[:2000])
    version.reviewer, version.reviewed_at = user, timezone.now()
    version.save(update_fields=["status", "reviewer", "reviewed_at", "updated_at"])
    audit.record(user, f"content.{'approved' if decision == 'approve' else 'changes_requested'}", version)
    return version


def publish_version(user, version_id):
    return publish(get_version(user, version_id), user)  # checks the lead role, archives the old one, re-indexes


def draft_section(user, version_id, heading: str, notes: str):
    """AI assist (D62): a draft of one section from the teacher's notes. Labelled "AI draft" in the studio."""
    version = get_version(user, version_id)
    if not allowed(user, version)["edit"]:
        raise ApiError(409, "conflict", "This version can't be edited now.")
    if not ai.is_configured():
        raise ApiError(503, "feature_unavailable", "AI drafting needs the AI service, which isn't set up here.")
    course = version.lesson.module.course
    payload = {
        "lesson_title": version.lesson.title,
        "heading": heading.strip() or version.lesson.title,
        "notes": notes.strip()[:2000],
        "class_number": course.class_level.number if course.class_level_id else None,
    }
    try:
        with ai.get_client() as client:
            result = client.draft_section(payload)
    except ai.AIServiceError as error:
        raise ApiError(503, "tutor_unavailable", "The AI helper isn't answering right now. Try again soon.") from error
    audit.record(
        user, "content.ai_draft", version, after={"provider": result.get("provider"), "heading": heading[:150]}
    )
    return result


def _text(section) -> str:
    return "\n\n".join(
        b.get("text", "") for b in section.get("blocks", []) if b.get("type") == "text" and b.get("text")
    )


def sections_out(version):
    return [{"heading": s.get("heading", ""), "text": _text(s)} for s in (version.sections if version else [])]


def comments_out(version):
    return [
        {"author": c.author.full_name, "text": c.text, "created_at": c.created_at}
        for c in version.comments.select_related("author")
    ]


def role_names(user) -> list[str]:
    roles = set(RoleGrant.objects.filter(user=user, revoked_at__isnull=True).values_list("role", flat=True))
    return sorted(roles | ({"super_admin"} if is_super_admin(user) else set()))
