"""Teacher applications API (T1, T2, A6; D68). Rules live in services."""

from django.contrib.auth import login

from apps.accounts.api import BACKEND, auth_router, me_router
from apps.accounts.schemas import MeOut
from apps.accounts.services import me_payload
from apps.console.api import console_router
from apps.core.http import client_ip
from apps.core.throttling import signup_throttle

from . import services
from .schemas import ApplicationListOut, ApplicationOut, DecideIn, TeacherSignupIn


@auth_router.post("/signup/teacher", response={201: MeOut}, throttle=signup_throttle, auth=None)
def signup_teacher(request, payload: TeacherSignupIn):
    """Apply to teach: a teacher account with no roles plus the application (T1)."""
    user = services.signup_teacher(payload, ip=client_ip(request))
    login(request, user, backend=BACKEND)
    return 201, me_payload(user)


@me_router.get("/application", response=ApplicationOut, tags=["applications"])
def my_application(request):
    """The applicant's own application and its status (T2)."""
    return services.my_application(request.user)


@console_router.get("/applications", response=ApplicationListOut, tags=["applications"])
def list_applications(request, status: str = "submitted"):
    return services.list_applications(request.user, status)


@console_router.post("/applications/{application_id}", response=ApplicationOut, tags=["applications"])
def decide(request, application_id: int, payload: DecideIn):
    """Approve with scoped role grants, or turn down with a note (A6)."""
    grants = [g.dict() for g in payload.grants]
    return services.decide(request.user, application_id, payload.decision, payload.note, grants, ip=client_ip(request))
