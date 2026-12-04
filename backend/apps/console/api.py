"""The admin console API (A1, A10; D63). Read-only numbers; rules live in services."""

from ninja import Router
from ninja.security import django_auth

from apps.core.http import client_ip
from apps.tutor import oversight
from apps.tutor.schemas import FlagUpdateIn, SafetyFlagDetailOut, SafetyQueueOut

from . import services
from .schemas import ConsoleHomeOut

console_router = Router(tags=["console"], auth=django_auth)


@console_router.get("/home", response=ConsoleHomeOut)
def console_home(request):
    return services.home(request.user)


@console_router.get("/safety", response=SafetyQueueOut)
def safety_queue(request, status: str = "open"):
    """The safety queue (A8, D64): flags with that status, critical first. Operations and super admins only."""
    return oversight.safety_queue(request.user, status)


@console_router.get("/safety/{flag_id}", response=SafetyFlagDetailOut)
def safety_flag(request, flag_id: int):
    """One flag with its whole chat. Every look is audited."""
    return oversight.flag_detail(request.user, flag_id, ip=client_ip(request))


@console_router.post("/safety/{flag_id}", response=SafetyFlagDetailOut)
def update_safety_flag(request, flag_id: int, payload: FlagUpdateIn):
    """Mark reviewed, or close with a note on what was done."""
    return oversight.update_flag(request.user, flag_id, payload.status, payload.note, ip=client_ip(request))
