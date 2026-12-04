from datetime import date, datetime
from typing import Optional
from uuid import UUID

from ninja import Schema


class SkillBrief(Schema):
    code: str
    name: str


class LessonOut(Schema):
    id: UUID
    title: str
    course_slug: str
    course_title: str
    module_title: str
    version_no: int
    sections: list[dict]
    skills: list[SkillBrief]
    has_quiz: bool
    # An unsubmitted quiz attempt on this lesson: the web app offers "continue the quiz", and the AI tutor gives
    # hints only until it is submitted (tutor quiz guard).
    quiz_in_progress: bool


class FinishOut(Schema):
    finished: bool
    course_completed: bool
    next_lesson_id: Optional[UUID] = None


class LessonBrief(Schema):
    id: UUID
    title: str
    course_title: str


class ReviewOut(Schema):
    skill_code: str
    skill_name: str
    level: str
    lesson_id: Optional[UUID] = None


class TodayOut(Schema):
    next_lesson: Optional[LessonBrief] = None
    review: Optional[ReviewOut] = None
    next_session: Optional[dict] = None  # arrives with the batches app
    streak_days: int


class MasteryOut(Schema):
    code: str
    name: str
    subject: str
    level: str
    score: float
    evidence: int


class CompletedCourseOut(Schema):
    slug: str
    title: str
    completed_at: datetime


class QuizHistoryOut(Schema):
    lesson_title: str
    score: int
    max_score: int
    submitted_at: datetime


class RecordOut(Schema):
    mastery: list[MasteryOut]
    completed_courses: list[CompletedCourseOut]
    quizzes: list[QuizHistoryOut]
    lessons_finished: int


class NextLessonOut(Schema):
    id: UUID
    title: str


class CourseProgressOut(Schema):
    id: UUID
    slug: str
    title: str
    subject: str
    class_number: Optional[int] = None
    enrolled: bool
    lessons_total: int
    lessons_finished: int
    percent: int
    completed: bool
    next_lesson: Optional[NextLessonOut] = None


class MyCoursesOut(Schema):
    courses: list[CourseProgressOut]


class MasterySummaryOut(Schema):
    not_started: int
    weak: int
    developing: int
    mastered: int


class ChildBriefOut(Schema):
    id: UUID
    full_name: str
    class_number: int
    status: str


class ChildProgressOut(Schema):
    child: ChildBriefOut
    courses: list[CourseProgressOut]
    mastery: MasterySummaryOut
    recent_quizzes: list[QuizHistoryOut]
    lessons_finished: int
    streak_days: int
    deletes_on: Optional[date] = None  # paused or never approved: when the data will be deleted (D69)


class ParentAlertOut(Schema):
    kind: str  # safety | waiting | inactive | weak
    tone: str  # danger | warn | accent | muted
    child_id: UUID
    child_name: str
    title: str
    body: str
    href: Optional[str] = None
    at: Optional[datetime] = None


class WeekFactsOut(Schema):
    active_days: int
    lessons_finished: list[str]
    quizzes: int
    average_percent: Optional[int] = None
    newly_mastered: list[str]
    needs_practice: list[str]
    tutor_questions: int
    tutor_topics: list[str]
    streak_days: int


class WeeklyReportOut(Schema):
    period_start: date
    period_end: date
    facts: WeekFactsOut
    text: str
    written_by_ai: bool
    prompt_version: Optional[str] = None
    created_at: Optional[datetime] = None
