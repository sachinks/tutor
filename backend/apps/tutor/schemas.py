from datetime import datetime
from typing import Annotated, Literal, Optional
from uuid import UUID

from ninja import Schema
from pydantic import Field, StringConstraints

ModeName = Literal["explain", "socratic", "hint"]
Message = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class StartIn(Schema):
    lesson_id: UUID
    mode: ModeName = "explain"


class MessageIn(Schema):
    message: Message
    mode: ModeName = "explain"


class Citation(Schema):
    label: str
    heading: str


class MessageOut(Schema):
    id: int
    role: str
    text: str
    mode: str
    blocked: bool
    off_topic: bool
    citations: list[Citation]
    created_at: datetime

    @staticmethod
    def resolve_citations(obj):
        return [{"label": c.get("label", ""), "heading": c.get("heading", "")} for c in obj.citations or []]


class UsageOut(Schema):
    used: int
    limit: int
    left: int


class ConversationOut(Schema):
    id: UUID
    lesson_id: UUID
    lesson_title: str
    mode: str
    created_at: datetime
    last_message_at: datetime

    @staticmethod
    def resolve_lesson_title(obj):
        return obj["lesson_title"] if isinstance(obj, dict) else obj.lesson.title


class ConversationDetailOut(ConversationOut):
    messages: list[MessageOut] = Field(default_factory=list)
    usage: UsageOut


# ---------- oversight (D64) ----------


class OversightMessageOut(Schema):
    role: str
    text: str
    created_at: datetime
    flagged: bool


class TutorTopicOut(Schema):
    lesson_title: str
    course_title: str
    questions: int
    last_at: datetime


class FlaggedChatOut(Schema):
    conversation_id: UUID
    lesson_title: str
    course_title: str
    flagged_at: datetime
    categories: list[str]
    severity: str
    status: str
    messages: list[OversightMessageOut]


class ChildTutorOut(Schema):
    days: int
    topics: list[TutorTopicOut]
    flagged: list[FlaggedChatOut]


class SafetyFlagOut(Schema):
    id: int
    severity: str
    category: str
    category_label: str
    stage: str
    status: str
    parent_visible: bool
    student_name: str
    class_number: Optional[int] = None
    lesson_title: str
    created_at: datetime
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    note: str


class SafetyFlagDetailOut(SafetyFlagOut):
    messages: list[OversightMessageOut]


class SafetyCountsOut(Schema):
    open: int
    reviewed: int
    closed: int


class SafetyQueueOut(Schema):
    status: str
    counts: SafetyCountsOut
    flags: list[SafetyFlagOut]


class FlagUpdateIn(Schema):
    status: Literal["reviewed", "closed"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
