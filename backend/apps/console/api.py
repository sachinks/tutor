"""The admin console API (A1, A10; D63). Read-only numbers; rules live in services."""

from ninja import Router
from ninja.security import django_auth

from . import services
from .schemas import ConsoleHomeOut

console_router = Router(tags=["console"], auth=django_auth)


@console_router.get("/home", response=ConsoleHomeOut)
def console_home(request):
    return services.home(request.user)
