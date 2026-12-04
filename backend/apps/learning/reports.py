"""The weekly parent report (P7; D66): facts from the learner record, written up as a short note by the AI service.

    facts     counted here from real rows for the 7 IST days ending today: days active, lessons finished, quizzes and
              their average, skills newly mastered, skills needing practice, questions to the tutor and their topics
    note      the AI service writes it from the facts alone; the child is "[child]" there and gets their first name
              only here, so no name or contact detail leaves Django. Without the AI service (or if it fails) a plain
              summary is written here instead and not stored, so the next visit tries the AI again
    stored    one per child and day (WeeklyReport), so a parent opening the page twice costs one model call

Email delivery on Sunday evening waits for the messaging provider; the same function will feed it.
"""

import logging
from datetime import datetime, time, timedelta

from django.db import IntegrityError
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.aiservice import client as ai
from apps.assessment.models import Attempt
from apps.tutor.models import TutorMessage

from .models import LessonProgress, MasteryState, WeeklyReport
from .planner import streak_days

logger = logging.getLogger("tutor.learning.reports")
DAYS = 7
MAX_NAMES = 5


def period(today=None):
    end = today or timezone.localdate()
    return end - timedelta(days=DAYS - 1), end


def facts_for(child, start, end) -> dict:
    tz = timezone.get_current_timezone()
    since = timezone.make_aware(datetime.combine(start, time.min))
    until = timezone.make_aware(datetime.combine(end + timedelta(days=1), time.min))

    finished = LessonProgress.objects.filter(student=child, finished_at__gte=since, finished_at__lt=until)
    quizzes = Attempt.objects.filter(student=child, submitted_at__gte=since, submitted_at__lt=until)
    asked = TutorMessage.objects.filter(
        conversation__student=child, role=TutorMessage.Role.STUDENT, created_at__gte=since, created_at__lt=until
    )
    days = set()
    for qs, field in ((finished, "finished_at"), (quizzes, "submitted_at"), (asked, "created_at")):
        days |= set(qs.annotate(day=TruncDate(field, tzinfo=tz)).order_by().values_list("day", flat=True).distinct())
    scored = [(a.score or 0, a.max_score) for a in quizzes if a.max_score]
    average = round(100 * sum(s for s, _ in scored) / sum(m for _, m in scored)) if scored else None
    mastered = MasteryState.objects.filter(
        student=child, level=MasteryState.Level.MASTERED, updated_at__gte=since, updated_at__lt=until
    ).select_related("skill")
    weak = MasteryState.objects.filter(student=child, level=MasteryState.Level.WEAK).select_related("skill")
    topics = list(dict.fromkeys(asked.order_by("-created_at").values_list("conversation__lesson__title", flat=True)))
    return {
        "active_days": len(days),
        "lessons_finished": list(finished.order_by("finished_at").values_list("lesson__title", flat=True))[:20],
        "quizzes": quizzes.count(),
        "average_percent": average,
        "newly_mastered": [m.skill.name for m in mastered.order_by("-updated_at")[:MAX_NAMES]],
        "needs_practice": [m.skill.name for m in weak.order_by("-updated_at")[:MAX_NAMES]],
        "tutor_questions": asked.count(),
        "tutor_topics": topics[:MAX_NAMES],
        "streak_days": streak_days(child),
    }


def _plain(facts) -> str:
    """Written here when the AI service can't help: the same facts, plainly."""
    lessons = len(facts["lessons_finished"])
    text = (
        f"In the last 7 days [child] studied on {facts['active_days']} "
        f"day{'s' if facts['active_days'] != 1 else ''} and finished {lessons} lesson{'s' if lessons != 1 else ''}."
    )
    if facts["quizzes"]:
        text += f" Quizzes taken: {facts['quizzes']}"
        text += f", average {facts['average_percent']}%." if facts["average_percent"] is not None else "."
    if facts["newly_mastered"]:
        text += f"\n\nNewly mastered: {', '.join(facts['newly_mastered'])}."
    if facts["needs_practice"]:
        text += f"\n\nNeeds practice: {', '.join(facts['needs_practice'][:3])}."
    return text


def _class_number(child):
    profile = getattr(child, "student_profile", None)
    return profile.class_level.number if profile else None


def weekly_report(child, today=None) -> dict:
    start, end = period(today)
    stored = WeeklyReport.objects.filter(student=child, period_end=end).first()
    if stored is None:
        facts = facts_for(child, start, end)
        result = None
        if ai.is_configured():
            payload = {
                "week": f"{start:%d %b} to {end:%d %b %Y}",
                "class_number": _class_number(child),
                "facts": facts,
            }
            try:
                with ai.get_client() as client:
                    result = client.weekly_report(payload)
            except ai.AIServiceError as error:
                logger.warning("weekly report: AI service failed (%s); plain summary instead", error)
        if result and result.get("text"):
            try:
                stored = WeeklyReport.objects.create(
                    student=child,
                    period_start=start,
                    period_end=end,
                    facts=facts,
                    text=result["text"][:4000],
                    provider=str(result.get("provider") or "")[:40],
                    model=str(result.get("model") or "")[:100],
                    prompt_version=str(result.get("prompt_version") or "")[:40],
                )
            except IntegrityError:  # two tabs at once: keep the first
                stored = WeeklyReport.objects.get(student=child, period_end=end)
        else:
            stored = WeeklyReport(
                student=child, period_start=start, period_end=end, facts=facts, text=_plain(facts), provider="summary"
            )
    first = child.full_name.split(" ")[0] or child.full_name
    return {
        "period_start": stored.period_start,
        "period_end": stored.period_end,
        "facts": stored.facts,
        "text": stored.text.replace("[child]", first),
        "written_by_ai": stored.provider != "summary",
        "prompt_version": stored.prompt_version or None,
        "created_at": stored.created_at,
    }
