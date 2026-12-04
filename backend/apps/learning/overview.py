"""Read models for the web app's home screens: a student's courses with progress, and a parent's view of a child.

Every function runs a fixed number of queries however many courses, lessons or answers exist (quality backlog Q2).
Only lessons with published content count, the same rule as the planner and course completion (#59).
"""

from django.db.models import Count

from apps.accounts.privacy import deletes_on
from apps.assessment.models import Attempt
from apps.catalogue.models import Course, Lesson, PublishStatus
from apps.content.models import ContentVersion

from .access import entitled_course_ids
from .models import CourseCompletion, LessonProgress, MasteryState
from .planner import openable, streak_days

RECENT_QUIZZES = 5


def _published_lessons():
    return Lesson.objects.filter(
        versions__kind=ContentVersion.Kind.LESSON, versions__status=ContentVersion.Status.PUBLISHED
    )


def course_progress(student, entitled: set | None = None) -> list[dict]:
    """The student's courses: every course they're enrolled in, plus courses they've started through free lessons.

    Per course: lessons with content, lessons finished, percent, completed (C4) and the next unfinished lesson in
    course order. Sorted: unfinished courses first, then by title.
    """
    if entitled is None:
        entitled = entitled_course_ids(student)
    finished = LessonProgress.objects.filter(student=student, status=LessonProgress.Status.FINISHED)
    started = set(
        LessonProgress.objects.filter(student=student).values_list("lesson__module__course_id", flat=True).distinct()
    )
    courses = list(
        Course.objects.filter(id__in=entitled | started, status=PublishStatus.PUBLISHED)
        .select_related("subject", "class_level")
        .order_by("title")
    )
    ids = [c.id for c in courses]
    totals = dict(
        _published_lessons()
        .filter(module__course_id__in=ids)
        .values("module__course_id")
        .annotate(n=Count("id", distinct=True))
        .values_list("module__course_id", "n")
    )
    done = dict(
        _published_lessons()
        .filter(module__course_id__in=ids, id__in=finished.values("lesson_id"))
        .values("module__course_id")
        .annotate(n=Count("id", distinct=True))
        .values_list("module__course_id", "n")
    )
    completed = set(
        CourseCompletion.objects.filter(student=student, course_id__in=ids).values_list("course_id", flat=True)
    )
    # First unfinished lesson the student can open, per course in course order (PostgreSQL DISTINCT ON). For a course
    # started through its free module that is the next free lesson, never a locked one (D52).
    next_lessons = {
        row["module__course_id"]: row
        for row in _published_lessons()
        .filter(openable(entitled, started), module__course_id__in=ids)
        .exclude(id__in=finished.values("lesson_id"))
        .order_by("module__course_id", "module__position", "position")
        .distinct("module__course_id")
        .values("module__course_id", "id", "title")
    }
    result = []
    for course in courses:
        total, finished_count = totals.get(course.id, 0), done.get(course.id, 0)
        nxt = next_lessons.get(course.id)
        result.append(
            {
                "id": course.id,
                "slug": course.slug,
                "title": course.title,
                "subject": course.subject.slug,
                "class_number": course.class_level.number if course.class_level else None,
                "enrolled": course.id in entitled,
                "lessons_total": total,
                "lessons_finished": finished_count,
                "percent": round(100 * finished_count / total) if total else 0,
                "completed": course.id in completed,
                "next_lesson": {"id": nxt["id"], "title": nxt["title"]} if nxt else None,
            }
        )
    result.sort(key=lambda c: (c["completed"], c["title"]))
    return result


def mastery_summary(student) -> dict[str, int]:
    counts = dict(
        MasteryState.objects.filter(student=student).values("level").annotate(n=Count("id")).values_list("level", "n")
    )
    return {level: counts.get(level, 0) for level in MasteryState.Level.values}


def recent_quizzes(student, limit: int = RECENT_QUIZZES) -> list[dict]:
    attempts = (
        Attempt.objects.filter(student=student, submitted_at__isnull=False)
        .select_related("lesson")
        .order_by("-submitted_at")[:limit]
    )
    return [
        {
            "lesson_title": a.lesson.title if a.lesson else "",
            "score": a.score or 0,
            "max_score": a.max_score,
            "submitted_at": a.submitted_at,
        }
        for a in attempts
    ]


def child_progress(child) -> dict:
    """What a parent sees about one child: progress and results, never tutor chat text (D40; flagged topics come
    with milestone 5b)."""
    profile = child.student_profile
    return {
        "child": {
            "id": child.pk,
            "full_name": child.full_name,
            "class_number": profile.class_level.number,
            "status": profile.status,
        },
        "courses": course_progress(child),
        "mastery": mastery_summary(child),
        "recent_quizzes": recent_quizzes(child),
        "lessons_finished": LessonProgress.objects.filter(student=child, status=LessonProgress.Status.FINISHED).count(),
        "streak_days": streak_days(child),
        "deletes_on": deletes_on(child),
    }


def lesson_states(student, course) -> tuple[bool, set]:
    """(enrolled in this course?, ids of this course's lessons the student finished) for the course page."""
    enrolled = course.id in entitled_course_ids(student)
    finished = set(
        LessonProgress.objects.filter(
            student=student, status=LessonProgress.Status.FINISHED, lesson__module__course=course
        ).values_list("lesson_id", flat=True)
    )
    return enrolled, finished
