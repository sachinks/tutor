"""Accounts & consent API — API_CONTRACTS.md §2.1–2.2."""

import json
from datetime import date
from typing import Annotated, Optional
from uuid import UUID

from django.contrib.auth import authenticate, login, logout
from django.http import HttpResponse
from django.middleware.csrf import get_token
from ninja import Router, Schema
from ninja.security import django_auth
from pydantic import StringConstraints

from apps.core.errors import ApiError
from apps.core.http import client_ip
from apps.core.throttling import (
    consent_link_throttle,
    consent_send_throttle,
    login_throttle,
    otp_throttle,
    signup_throttle,
)

from . import lockout, privacy, services
from .schemas import (
    AddChildIn,
    ApproveIn,
    ChildOut,
    ConsentAcceptIn,
    ConsentLinkOut,
    ConsentTextOut,
    LoginIn,
    MeOut,
    OkOut,
    OtpSendIn,
    OtpVerifyIn,
    ParentContactIn,
    ParentSignupIn,
    PasswordResetIn,
    StudentSignupIn,
)

BACKEND = "apps.accounts.backends.EmailOrMobileBackend"

auth_router = Router(tags=["auth"], auth=None)  # public; logout overrides with django_auth
me_router = Router(tags=["auth"], auth=django_auth)
consent_router = Router(tags=["consent"], auth=None)  # link pages public; student/parent actions override
parent_router = Router(tags=["parent"], auth=django_auth)


# --- §2.1 auth ------------------------------------------------------------------------


@auth_router.get("/csrf", response=dict)
def csrf(request):
    """Sets the CSRF cookie; the web app sends the token back in the X-CSRFToken header."""
    return {"csrf_token": get_token(request)}


@auth_router.post("/otp/send", response=OkOut, throttle=otp_throttle)
def otp_send(request, payload: OtpSendIn):
    services.issue_otp(payload.destination, payload.purpose)
    return {"ok": True, "message": "If this contact is registered, a code has been sent."}


@auth_router.post("/otp/verify", response=MeOut, throttle=otp_throttle)
def otp_verify(request, payload: OtpVerifyIn):
    if payload.purpose == "reset_password":
        raise ApiError(400, "validation_error", "Use /auth/password/reset for password resets.")
    user = services.check_otp(payload.destination, payload.purpose, payload.code)
    if payload.purpose == "login":
        login(request, user, backend=BACKEND)
    return services.me_payload(user)


@auth_router.post("/password/reset", response=OkOut, throttle=otp_throttle)
def password_reset(request, payload: PasswordResetIn):
    services.reset_password(payload.destination, payload.code, payload.new_password)
    return {"ok": True, "message": "Password changed. You can log in now."}


@auth_router.post("/signup/student", response={201: MeOut}, throttle=signup_throttle)
def signup_student(request, payload: StudentSignupIn):
    user = services.signup_student(payload, ip=client_ip(request))
    login(request, user, backend=BACKEND)
    return 201, services.me_payload(user)


@auth_router.post("/signup/parent", response={201: MeOut}, throttle=signup_throttle)
def signup_parent(request, payload: ParentSignupIn):
    user = services.signup_parent(payload, ip=client_ip(request))
    login(request, user, backend=BACKEND)
    return 201, services.me_payload(user)


@auth_router.post("/login", response=MeOut, throttle=login_throttle)
def do_login(request, payload: LoginIn):
    identifier = payload.identifier.strip()
    try:
        identifier = services.normalize_contact(identifier)[1]
    except ApiError:
        pass  # let authentication fail normally
    user = authenticate(request, username=identifier, password=payload.password)
    if user is None:
        if lockout.is_locked(identifier):
            raise ApiError(
                429,
                "login_locked",
                "Too many wrong passwords. Try again in 15 minutes, or reset your password with a one-time code.",
            )
        raise ApiError(400, "invalid_credentials", "Wrong email/mobile or password.")
    login(request, user, backend=BACKEND)
    return services.me_payload(user)


@auth_router.post("/logout", response=OkOut, auth=django_auth)
def do_logout(request):
    logout(request)
    return {"ok": True}


@me_router.get("", response=MeOut)
def me(request):
    return services.me_payload(request.user)


# --- §2.2 consent -------------------------------------------------------------------------


@consent_router.post("/requests/resend", response=OkOut, auth=django_auth, throttle=consent_send_throttle)
def resend(request):
    services.resend_approval(request.user)
    return {"ok": True, "message": "Approval link sent again."}


@consent_router.patch("/requests/parent-contact", response=OkOut, auth=django_auth, throttle=consent_send_throttle)
def change_parent_contact(request, payload: ParentContactIn):
    services.change_parent_contact(request.user, payload.parent_contact)
    return {"ok": True, "message": "A new approval link was sent."}


@consent_router.get("/current", response=ConsentTextOut, throttle=consent_link_throttle)
def current_text(request):
    """The consent text in force, for a parent to read before adding a child or turning an account back on (D54)."""
    text = services.current_consent_text()
    return {"consent_version": text.version, "consent_text": text.body}


@consent_router.get("/link/{token}", response=ConsentLinkOut, throttle=consent_link_throttle)
def link_details(request, token: str):
    req = services.get_request_for_token(token)
    text = services._current_consent_text()
    profile = req.student.student_profile
    return {
        "child_first_name": req.student.get_short_name(),
        "class_label": profile.class_level.label,
        "consent_version": text.version,
        "consent_text": text.body,
    }


@consent_router.post("/link/{token}/approve", response=OkOut, auth=django_auth, throttle=consent_link_throttle)
def approve(request, token: str, payload: ApproveIn):
    if not payload.accept:
        raise ApiError(400, "validation_error", "Tick the consent box to approve.", {"accept": "required"})
    req = services.get_request_for_token(token)
    services.approve_request(
        req, request.user, payload.relationship, ip=client_ip(request), consent_version=payload.consent_version
    )
    return {"ok": True, "message": "Approved. Your child can now start learning."}


@consent_router.post("/link/{token}/report", response=OkOut, throttle=consent_link_throttle)
def report(request, token: str):
    req = services.get_request_for_token(token)
    services.report_request(req, ip=client_ip(request))
    return {"ok": True, "message": "Thank you. This request has been blocked."}


@parent_router.post("/children", response={201: ChildOut}, throttle=signup_throttle)
def add_child(request, payload: AddChildIn):
    child = services.add_child(request.user, payload, ip=client_ip(request))
    profile = child.student_profile
    return 201, {
        "id": child.pk,
        "full_name": child.full_name,
        "class_number": profile.class_level.number,
        "status": profile.status,
    }


@parent_router.post("/children/{child_id}/consent/withdraw", response=OkOut)
def withdraw(request, child_id: UUID):
    services.withdraw_consent(request.user, child_id, ip=client_ip(request))
    return {"ok": True, "message": "Consent withdrawn. The account is paused."}


@parent_router.post("/children/{child_id}/consent/restore", response=OkOut)
def restore(request, child_id: UUID, payload: ConsentAcceptIn):
    services.restore_consent(request.user, child_id, payload.accept, payload.consent_version, ip=client_ip(request))
    return {"ok": True, "message": "Consent restored."}


class DeleteChildIn(Schema):
    confirm: Annotated[str, StringConstraints(strip_whitespace=True, max_length=150)]
    now: bool = False


class DeleteChildOut(Schema):
    deleted: bool
    deletes_on: Optional[date] = None


@parent_router.get("/children/{child_id}/export", response={200: dict})
def export_child(request, child_id: UUID):
    """Everything TUTOR holds about the child, as a JSON file (P8, D69). Audited."""
    data = privacy.export_child(request.user, child_id, ip=client_ip(request))
    response = HttpResponse(
        json.dumps(data, ensure_ascii=False, indent=2, default=str), content_type="application/json; charset=utf-8"
    )
    response["Content-Disposition"] = f'attachment; filename="tutor-data-{child_id}.json"'
    return response


@parent_router.post("/children/{child_id}/delete", response=DeleteChildOut)
def delete_child(request, child_id: UUID, payload: DeleteChildIn):
    """Pause now and delete after 30 days (or at once with `now`), confirmed by typing the child's first name (D69)."""
    return privacy.request_deletion(request.user, child_id, payload.confirm, now=payload.now, ip=client_ip(request))
