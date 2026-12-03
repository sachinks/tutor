"""The warm-up check (S6, D61). Adaptive in the simplest honest way: ask about each skill the course teaches; when an
answer is wrong, ask next about that skill's prerequisites (often an earlier class: Class 8 rational numbers rest on
Class 6 fractions), so the result says what to refresh, not just a score. Every answer is first mastery evidence."""

from django.db import transaction
from django.utils import timezone

from apps.assessment.models import Question, QuestionVersion
from apps.catalogue.models import Course, Lesson, LessonSkill, PublishStatus, Skill, SkillPrerequisite
from apps.core.errors import ApiError
from apps.learning.access import can_open_lesson, require_active_student
from apps.learning.mastery import record_evidence

from .models import Warmup

MAX_QUESTIONS = 12


def _course_skills(course) -> list[int]:
    """Skills the course teaches, in lesson order, each once."""
    seen, ordered = set(), []
    links = (
        LessonSkill.objects.filter(lesson__module__course=course, role=LessonSkill.Role.TEACHES)
        .order_by("lesson__module__position", "lesson__position", "id")
        .values_list("skill_id", flat=True)
    )
    for skill_id in links:
        if skill_id not in seen:
            seen.add(skill_id)
            ordered.append(skill_id)
    return ordered


def _question_for(skill_id):
    """A published multiple-choice question about the skill: warm-up questions first, then the easiest quiz one."""
    return (
        QuestionVersion.objects.filter(
            status=QuestionVersion.Status.PUBLISHED, question__skill_id=skill_id, question__type=Question.Type.MCQ
        )
        .order_by("-question__purpose", "question__difficulty", "question__position", "question__id")
        .select_related("question")
        .first()
    )


def _advance(w: Warmup):
    """Put the next askable skill's question on screen, or finish."""
    w.current = None
    while w.queue and len(w.probed) < MAX_QUESTIONS:
        skill_id = w.queue.pop(0)
        if str(skill_id) in w.probed:
            continue
        version = _question_for(skill_id)
        if version:
            w.current = {"skill": skill_id, "version": str(version.id)}
            break
    if w.current is None:
        w.status, w.finished_at = Warmup.Status.DONE, timezone.now()


@transaction.atomic
def start(student, course_slug: str) -> Warmup:
    require_active_student(student)
    course = Course.objects.filter(slug=course_slug, status=PublishStatus.PUBLISHED).first()
    if not course:
        raise ApiError(404, "not_found", "Course not found.")
    skills = _course_skills(course)
    if not skills:
        raise ApiError(409, "conflict", "This course has no warm-up yet.")
    w = Warmup(student=student, course=course, queue=skills, probed={})
    _advance(w)
    if w.status == Warmup.Status.DONE:
        raise ApiError(409, "conflict", "This course has no warm-up questions yet.")
    w.save()
    return w


def get(student, warmup_id) -> Warmup:
    w = Warmup.objects.filter(pk=warmup_id, student=student).select_related("course").first()
    if not w:
        raise ApiError(404, "not_found", "Warm-up not found.")
    return w


@transaction.atomic
def answer(student, warmup_id, choice_index: int) -> Warmup:
    require_active_student(student)
    w = Warmup.objects.select_for_update().filter(pk=warmup_id, student=student).first()
    if not w:
        raise ApiError(404, "not_found", "Warm-up not found.")
    if w.status != Warmup.Status.IN_PROGRESS or not w.current:
        raise ApiError(409, "conflict", "This warm-up is finished.")
    version = QuestionVersion.objects.select_related("question__skill").get(pk=w.current["version"])
    options = version.body.get("options") or []
    if not 0 <= choice_index < len(options):
        raise ApiError(400, "validation_error", "Choose one of the options.", {"choice_index": "out of range"})
    skill = version.question.skill
    correct = choice_index == version.body.get("answer_index")
    w.probed[str(skill.id)] = correct
    record_evidence(student, skill, 1.0 if correct else 0.0, source="warmup")
    if not correct:  # step down: ask about what this skill rests on, before anything else
        needed = list(
            SkillPrerequisite.objects.filter(skill=skill)
            .order_by("requires__code")
            .values_list("requires_id", flat=True)
        )
        w.queue = [s for s in needed if str(s) not in w.probed and s not in w.queue] + w.queue
    _advance(w)
    w.save()
    return w


def question_payload(w: Warmup):
    if not w.current:
        return None
    body = QuestionVersion.objects.get(pk=w.current["version"]).body
    return {"stem": body.get("stem", ""), "options": body.get("options") or []}  # never the answer


def result(student, w: Warmup):
    """What the student is ready for, what to refresh, and the lessons that teach it (earliest class first)."""
    skills = {s.id: s for s in Skill.objects.filter(id__in=[int(k) for k in w.probed])}
    course_skills = set(_course_skills(w.course))
    rows = [
        {
            "code": skills[int(k)].code,
            "name": skills[int(k)].name,
            "ready": ok,
            "in_this_course": int(k) in course_skills,
        }
        for k, ok in w.probed.items()
        if int(k) in skills
    ]
    weak = [int(k) for k, ok in w.probed.items() if not ok]
    lessons = (
        Lesson.objects.filter(
            skill_links__skill_id__in=weak,
            skill_links__role=LessonSkill.Role.TEACHES,
            module__course__status=PublishStatus.PUBLISHED,
        )
        .select_related("module__course__class_level")
        .distinct()
        .order_by("module__course__class_level__number", "module__position", "position")
    )
    bridges = [
        {
            "lesson_id": lesson.id,
            "title": lesson.title,
            "course_title": lesson.module.course.title,
            "course_slug": lesson.module.course.slug,
            "open": can_open_lesson(student, lesson),
        }
        for lesson in lessons[:6]
    ]
    ready = sum(1 for r in rows if r["ready"] and r["in_this_course"])
    total = sum(1 for r in rows if r["in_this_course"])
    return {"skills": rows, "bridge_lessons": bridges, "ready_count": ready, "course_skill_count": total}
