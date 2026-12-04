from datetime import datetime
from typing import Optional

from ninja import Schema


class NumbersOut(Schema):
    students_active: int
    students_awaiting: int
    students_paused: int
    parents: int
    signups_7d: int
    learners_7d: int
    lessons_finished_7d: int
    quizzes_7d: int
    tutor_questions_7d: int
    enrolments: int
    revenue_30d_paise: Optional[int] = None  # only for super admins and operations
    paid_orders_30d: Optional[int] = None


class QueueOut(Schema):
    key: str
    label: str
    count: int
    href: Optional[str] = None


class ActivityOut(Schema):
    days: list[str]  # ISO dates, IST, oldest first
    lessons_finished: list[int]
    quizzes: list[int]
    tutor_questions: list[int]
    learners: list[int]


class CourseStatOut(Schema):
    slug: str
    title: str
    enrolled: int
    lessons_finished_7d: int


class MasteryMixOut(Schema):
    mastered: int
    developing: int
    weak: int


class TutorStatsOut(Schema):
    replies_7d: int
    blocked_7d: int
    replaced_7d: int
    off_topic_7d: int
    avg_latency_ms: Optional[int] = None
    tokens_7d: int
    flags_open: int


class ConsoleHomeOut(Schema):
    roles: list[str]
    numbers: NumbersOut
    queues: list[QueueOut]
    activity: ActivityOut
    courses: list[CourseStatOut]
    mastery: MasteryMixOut
    tutor: TutorStatsOut
    generated_at: datetime
