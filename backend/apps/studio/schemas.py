from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from ninja import Schema


class WorkingOut(Schema):
    id: UUID
    version_no: int
    status: str
    author: str
    is_ai_draft: bool


class StudioLessonOut(Schema):
    id: UUID
    title: str
    course_title: str
    course_slug: str
    published_version_no: Optional[int] = None
    can_author: bool
    can_review: bool
    can_publish: bool
    working: Optional[WorkingOut] = None


class QueueItemOut(Schema):
    id: UUID
    lesson_title: str
    course_title: str
    version_no: int
    status: str
    author: str
    is_ai_draft: bool
    submitted_at: Optional[datetime] = None


class StudioHomeOut(Schema):
    roles: list[str]
    lessons: list[StudioLessonOut]
    to_review: list[QueueItemOut]
    to_publish: list[QueueItemOut]


class SectionIO(Schema):
    heading: str
    text: str


class CommentOut(Schema):
    author: str
    text: str
    created_at: datetime


class AllowedOut(Schema):
    edit: bool
    submit: bool
    review: bool
    publish: bool


class VersionOut(Schema):
    id: UUID
    lesson_id: UUID
    lesson_title: str
    course_title: str
    version_no: int
    status: str
    author: str
    reviewer: Optional[str] = None
    is_ai_draft: bool
    sections: list[SectionIO]
    live_sections: list[SectionIO]  # the published text, to compare against
    comments: list[CommentOut]
    allowed: AllowedOut
    checklist: list[str]


class SaveIn(Schema):
    sections: list[SectionIO]
    ai_used: bool = False


class ReviewIn(Schema):
    decision: Literal["approve", "request_changes"]
    comment: str = ""
    checklist: list[bool] = []


class AssistIn(Schema):
    heading: str
    notes: str = ""


class AssistOut(Schema):
    text: str
    provider: str
