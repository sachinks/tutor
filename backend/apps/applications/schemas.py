from datetime import datetime
from typing import Annotated, Literal, Optional

from ninja import Schema
from pydantic import Field, StringConstraints

from apps.accounts.schemas import Name, Password, _NeedsContact

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
TeachRole = Literal["author", "batch_teacher"]


class TeacherSignupIn(_NeedsContact):
    full_name: Name
    password: Password
    subjects: list[Short] = Field(min_length=1, max_length=6)
    class_numbers: list[int] = Field(min_length=1, max_length=7)
    boards: list[Short] = Field(default_factory=list, max_length=4)
    roles: list[TeachRole] = Field(min_length=1, max_length=2)
    mode: Literal["online", "centre", "both"] = "online"
    city: Short
    qualifications: Text
    experience: Text
    sample: Text


class GrantIO(Schema):
    role: Literal["author", "reviewer", "batch_teacher"]
    subject: str
    class_number: Optional[int] = None


class ApplicationOut(Schema):
    id: int
    full_name: str
    contact: str
    subjects: list[str]
    subject_names: list[str]
    class_numbers: list[int]
    boards: list[str]
    roles: list[str]
    mode: str
    city: str
    qualifications: str
    experience: str
    sample: str
    status: str
    note: str
    granted: list[GrantIO]
    decided_by: Optional[str] = None
    decided_at: Optional[datetime] = None
    created_at: datetime


class ApplicationListOut(Schema):
    status: str
    counts: dict[str, int]
    applications: list[ApplicationOut]


class DecideIn(Schema):
    decision: Literal["approve", "reject"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    grants: list[GrantIO] = Field(default_factory=list, max_length=40)
