from datetime import datetime
from typing import Optional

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
