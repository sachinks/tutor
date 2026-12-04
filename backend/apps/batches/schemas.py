from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from ninja import Schema


class TeacherOut(Schema):
    name: str
    bio: str


class BatchOut(Schema):
    id: UUID
    slug: str
    title: str
    course_title: str
    course_slug: str
    class_number: Optional[int] = None
    mode: str
    city: Optional[str] = None
    centre: Optional[str] = None
    schedule: str
    starts_on: date
    ends_on: date
    price_paise: int
    seats: int
    seats_left: int
    teacher: TeacherOut
    enrolled: bool


class SessionOut(Schema):
    id: UUID
    batch_title: str
    batch_slug: str
    starts_at: datetime
    duration_minutes: int
    status: str
    topic: Optional[str] = None
    meeting_url: Optional[str] = None  # enrolled students and the teacher only
    room: Optional[str] = None
    centre: Optional[str] = None


class AttendanceSummaryOut(Schema):
    held: int
    present: int
    late: int
    absent: int


class BatchDetailOut(BatchOut):
    summary: str
    address: Optional[str] = None
    upcoming: list[SessionOut]
    sessions_total: int
    my_attendance: Optional[AttendanceSummaryOut] = None


class AttendanceMarkOut(Schema):
    starts_at: datetime
    status: str


class BatchAttendanceOut(AttendanceSummaryOut):
    batch_title: str
    batch_slug: str
    recent: list[AttendanceMarkOut]


class TeacherBatchOut(BatchOut):
    students: int
    held: int
    next_session: Optional[SessionOut] = None


class RosterOut(Schema):
    id: UUID
    full_name: str
    class_number: Optional[int] = None
    attended: int


class TeacherSessionOut(SessionOut):
    marked: int
    came: int


class ClassSkillOut(Schema):
    code: str
    name: str
    weak: int
    developing: int
    mastered: int


class TeacherBatchDetailOut(BatchOut):
    roster: list[RosterOut]
    held: int
    sessions: list[TeacherSessionOut]
    skills: list[ClassSkillOut]


class SessionStudentOut(Schema):
    id: UUID
    full_name: str
    status: Optional[str] = None


class SessionAttendanceOut(Schema):
    session: SessionOut
    can_mark: bool
    students: list[SessionStudentOut]


class MarkIn(Schema):
    student_id: UUID
    status: Literal["present", "late", "absent"]


class MarksIn(Schema):
    marks: list[MarkIn]
