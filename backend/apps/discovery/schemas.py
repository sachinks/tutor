from datetime import datetime
from typing import Optional
from uuid import UUID

from ninja import Schema


class OptionOut(Schema):
    id: str
    text: str


class QuestionOut(Schema):
    id: str
    text: str
    options: list[OptionOut]


class ExploratoryOut(Schema):
    version: str
    questions: list[QuestionOut]


class AnswersIn(Schema):
    answers: dict[str, str]  # question id → option id
    class_number: Optional[int] = None  # for course suggestions


class AreaOut(Schema):
    key: str
    label: str
    percent: int
    blurb: str


class SuggestionOut(Schema):
    slug: str
    title: str
    class_number: Optional[int] = None
    price_paise: int


class ResultOut(Schema):
    version: str
    top_area: str
    areas: list[AreaOut]  # highest first
    suggestions: list[SuggestionOut]
    saved_at: Optional[datetime] = None


class WarmupQuestionOut(Schema):
    stem: str
    options: list[str]


class WarmupSkillOut(Schema):
    code: str
    name: str
    ready: bool
    in_this_course: bool


class BridgeLessonOut(Schema):
    lesson_id: UUID
    title: str
    course_title: str
    course_slug: str
    open: bool


class WarmupResultOut(Schema):
    skills: list[WarmupSkillOut]
    bridge_lessons: list[BridgeLessonOut]
    ready_count: int
    course_skill_count: int


class WarmupOut(Schema):
    id: int
    course_slug: str
    course_title: str
    status: str  # in_progress | done
    asked: int
    max_questions: int
    question: Optional[WarmupQuestionOut] = None
    result: Optional[WarmupResultOut] = None


class WarmupAnswerIn(Schema):
    choice_index: int
