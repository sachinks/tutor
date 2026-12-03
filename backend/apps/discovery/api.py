"""The exploratory test (S3, D60). Anyone can take it; only a student with parental consent can save the result."""

from django.db.models import Q
from ninja import Router
from ninja.security import django_auth

from apps.catalogue.models import Course, PublishStatus
from apps.core.errors import ApiError
from apps.learning.access import require_active_student
from apps.learning.api import student_router

from . import exploratory, warmup
from .models import ExploratoryResult
from .schemas import AnswersIn, ExploratoryOut, ResultOut, WarmupAnswerIn, WarmupOut

exploratory_router = Router(tags=["discovery"], auth=None)
warmup_router = Router(tags=["discovery"], auth=django_auth)


def _suggestions(area: str, class_number: int | None):
    subjects = exploratory.AREAS[area]["subjects"]
    if not subjects:
        return []
    courses = Course.objects.filter(status=PublishStatus.PUBLISHED, subject__slug__in=subjects).select_related(
        "class_level"
    )
    if class_number:
        courses = courses.filter(Q(class_level__number=class_number) | Q(class_level__isnull=True))
    return [
        {
            "slug": c.slug,
            "title": c.title,
            "class_number": c.class_level.number if c.class_level else None,
            "price_paise": c.price_paise,
        }
        for c in courses.order_by("path_stage", "title")[:4]
    ]


def _result(version, percent, top, class_number, saved_at=None):
    areas = sorted(exploratory.AREAS, key=lambda a: (-percent[a], list(exploratory.AREAS).index(a)))
    return {
        "version": version,
        "top_area": top,
        "areas": [
            {
                "key": a,
                "label": exploratory.AREAS[a]["label"],
                "percent": percent[a],
                "blurb": exploratory.AREAS[a]["blurb"],
            }
            for a in areas
        ],
        "suggestions": _suggestions(top, class_number),
        "saved_at": saved_at,
    }


def _scored(payload: AnswersIn):
    try:
        percent = exploratory.score(payload.answers)
    except ValueError as error:
        raise ApiError(400, "validation_error", str(error), {"answers": "invalid"}) from None
    return percent, exploratory.top_area(percent)


@exploratory_router.get("", response=ExploratoryOut)
def questions(request):
    """The 12 questions. Options carry ids only; which area an option means stays on the server."""
    return {"version": exploratory.VERSION, "questions": exploratory.public_questions()}


@exploratory_router.post("/score", response=ResultOut)
def score(request, payload: AnswersIn):
    """The result, for anyone. Nothing is stored (S3)."""
    percent, top = _scored(payload)
    return _result(exploratory.VERSION, percent, top, payload.class_number)


@exploratory_router.post("/results", response={201: ResultOut}, auth=django_auth)
def save(request, payload: AnswersIn):
    """A student with parental consent keeps the result on their profile (opt-in, S3)."""
    profile = require_active_student(request.user)
    percent, top = _scored(payload)
    saved = ExploratoryResult.objects.create(
        student=request.user, version=exploratory.VERSION, answers=payload.answers, percent=percent, top_area=top
    )
    return 201, _result(saved.version, percent, top, profile.class_level.number, saved.created_at)


@student_router.get("/exploratory", response={200: ResultOut, 204: None}, tags=["discovery"])
def latest(request):
    """The student's latest saved result, or 204 if they never saved one."""
    profile = require_active_student(request.user)
    saved = request.user.exploratory_results.first()
    if not saved:
        return 204, None
    return _result(saved.version, saved.percent, saved.top_area, profile.class_level.number, saved.created_at)


def _warmup_out(student, w):
    done = w.status == "done"
    return {
        "id": w.id,
        "course_slug": w.course.slug,
        "course_title": w.course.title,
        "status": w.status,
        "asked": len(w.probed),
        "max_questions": warmup.MAX_QUESTIONS,
        "question": None if done else warmup.question_payload(w),
        "result": warmup.result(student, w) if done else None,
    }


@warmup_router.post("/{course_slug}/start", response={201: WarmupOut})
def start_warmup(request, course_slug: str):
    """Start a warm-up for a course (S6, D61); the first question comes back at once."""
    return 201, _warmup_out(request.user, warmup.start(request.user, course_slug))


@warmup_router.get("/attempts/{warmup_id}", response=WarmupOut)
def warmup_detail(request, warmup_id: int):
    return _warmup_out(request.user, warmup.get(request.user, warmup_id))


@warmup_router.post("/attempts/{warmup_id}/answer", response=WarmupOut)
def answer_warmup(request, warmup_id: int, payload: WarmupAnswerIn):
    """No right/wrong shown per question: it's a check of where to start, not a test. The result explains."""
    return _warmup_out(request.user, warmup.answer(request.user, warmup_id, payload.choice_index))
