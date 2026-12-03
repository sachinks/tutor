"""The content studio API (T3–T5, A4; D62). Rules live in services; these endpoints only translate."""

from uuid import UUID

from ninja import Router
from ninja.security import django_auth

from apps.content.services import published_version

from . import services
from .schemas import AssistIn, AssistOut, ReviewIn, SaveIn, StudioHomeOut, VersionOut

studio_router = Router(tags=["studio"], auth=django_auth)


def _queue_item(v):
    return {
        "id": v.id,
        "lesson_title": v.lesson.title,
        "course_title": v.lesson.module.course.title,
        "version_no": v.version_no,
        "status": v.status,
        "author": v.author.full_name,
        "is_ai_draft": v.is_ai_draft,
        "submitted_at": v.submitted_at,
    }


def _version_out(user, v):
    return {
        "id": v.id,
        "lesson_id": v.lesson_id,
        "lesson_title": v.lesson.title,
        "course_title": v.lesson.module.course.title,
        "version_no": v.version_no,
        "status": v.status,
        "author": v.author.full_name,
        "reviewer": v.reviewer.full_name if v.reviewer_id else None,
        "is_ai_draft": v.is_ai_draft,
        "sections": services.sections_out(v),
        "live_sections": services.sections_out(published_version(v.lesson)),
        "comments": services.comments_out(v),
        "allowed": services.allowed(user, v),
        "checklist": list(services.CHECKLIST),
    }


@studio_router.get("/home", response=StudioHomeOut)
def home(request):
    """The teacher's home (T3): their lessons, what waits for their review, what waits for them to publish."""
    rows = services.studio_home(request.user)
    return {
        "roles": services.role_names(request.user),
        "lessons": [
            {
                "id": r["lesson"].id,
                "title": r["lesson"].title,
                "course_title": r["lesson"].module.course.title,
                "course_slug": r["lesson"].module.course.slug,
                "published_version_no": r["published_no"],
                "can_author": r["can"]["author"],
                "can_review": r["can"]["review"],
                "can_publish": r["can"]["publish"],
                "working": {
                    "id": r["working"].id,
                    "version_no": r["working"].version_no,
                    "status": r["working"].status,
                    "author": r["working"].author.full_name,
                    "is_ai_draft": r["working"].is_ai_draft,
                }
                if r["working"]
                else None,
            }
            for r in rows
        ],
        "to_review": [_queue_item(v) for v in services.queue(request.user, services.S.IN_REVIEW)],
        "to_publish": [_queue_item(v) for v in services.queue(request.user, services.S.APPROVED)],
    }


@studio_router.post("/lessons/{lesson_id}/drafts", response={200: VersionOut, 201: VersionOut})
def start_draft(request, lesson_id: UUID):
    version, created = services.start_draft(request.user, lesson_id)
    return (201 if created else 200), _version_out(request.user, version)


@studio_router.get("/versions/{version_id}", response=VersionOut)
def version(request, version_id: UUID):
    return _version_out(request.user, services.get_version(request.user, version_id))


@studio_router.put("/versions/{version_id}", response=VersionOut)
def save(request, version_id: UUID, payload: SaveIn):
    sections = [s.dict() for s in payload.sections]
    return _version_out(request.user, services.save(request.user, version_id, sections, payload.ai_used))


@studio_router.post("/versions/{version_id}/submit", response=VersionOut)
def submit(request, version_id: UUID):
    return _version_out(request.user, services.submit(request.user, version_id))


@studio_router.post("/versions/{version_id}/review", response=VersionOut)
def review(request, version_id: UUID, payload: ReviewIn):
    v = services.review(request.user, version_id, payload.decision, payload.comment, payload.checklist)
    return _version_out(request.user, v)


@studio_router.post("/versions/{version_id}/publish", response=VersionOut)
def publish(request, version_id: UUID):
    return _version_out(request.user, services.publish_version(request.user, version_id))


@studio_router.post("/versions/{version_id}/assist", response=AssistOut)
def assist(request, version_id: UUID, payload: AssistIn):
    """AI assist (D62): a draft for one section, which the teacher edits; the version is then labelled AI draft."""
    result = services.draft_section(request.user, version_id, payload.heading, payload.notes)
    return {"text": result.get("text", ""), "provider": result.get("provider", "")}
