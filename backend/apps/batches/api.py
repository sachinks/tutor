"""Live batches API (D67). Rules live in services."""

from uuid import UUID

from ninja import Router
from ninja.security import django_auth

from apps.accounts.api import parent_router
from apps.accounts.services import child_of_parent
from apps.core.http import client_ip
from apps.learning.access import require_active_student
from apps.learning.api import student_router

from . import services
from .schemas import (
    BatchAttendanceOut,
    BatchDetailOut,
    BatchOut,
    MarksIn,
    SessionAttendanceOut,
    SessionOut,
    TeacherBatchDetailOut,
    TeacherBatchOut,
)

batches_router = Router(
    tags=["batches"], auth=None
)  # public listing; a logged-in student sees what fits their class and city
teach_router = Router(tags=["teach"], auth=django_auth)


@batches_router.get("", response=list[BatchOut])
def list_batches(request):
    return services.list_batches(request.user)


@batches_router.get("/{slug}", response=BatchDetailOut)
def batch_detail(request, slug: str):
    return services.batch_detail(request.user, slug)


@student_router.get("/sessions", response=list[SessionOut], tags=["batches"])
def my_sessions(request):
    """Upcoming live classes in the student's batches, with the meeting link (S8)."""
    require_active_student(request.user)
    return services.my_sessions(request.user)


@student_router.get("/attendance", response=list[BatchAttendanceOut], tags=["batches"])
def my_attendance(request):
    """The student's attendance per batch (S11)."""
    return services.attendance_record(request.user)


@parent_router.get("/children/{child_id}/attendance", response=list[BatchAttendanceOut], tags=["parent"])
def child_attendance(request, child_id: UUID):
    """A child's attendance per batch (P6). Anyone who isn't this child's parent gets 404."""
    return services.attendance_record(child_of_parent(request.user, child_id))


@teach_router.get("/batches", response=list[TeacherBatchOut])
def teacher_batches(request):
    return services.teacher_batches(request.user)


@teach_router.get("/batches/{batch_id}", response=TeacherBatchDetailOut)
def teacher_batch(request, batch_id: UUID):
    return services.teacher_batch(request.user, batch_id)


@teach_router.get("/sessions/{session_id}/attendance", response=SessionAttendanceOut)
def session_attendance(request, session_id: UUID):
    return services.session_attendance(request.user, session_id)


@teach_router.put("/sessions/{session_id}/attendance", response=SessionAttendanceOut)
def mark_attendance(request, session_id: UUID, payload: MarksIn):
    marks = [m.dict() for m in payload.marks]
    return services.mark_attendance(request.user, session_id, marks, ip=client_ip(request))
