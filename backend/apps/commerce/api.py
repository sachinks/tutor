"""Enrolment requests (S7) and the parent's checkout and payments (P4, P5; demo checkout D58)."""

from uuid import UUID

from ninja import Header, Router
from ninja.security import django_auth

from apps.accounts.api import parent_router
from apps.accounts.services import require_parent
from apps.core.http import client_ip
from apps.learning.api import student_router

from . import services
from .schemas import EnrolmentRequestIn, EnrolmentRequestOut, OrderOut, PayDemoIn

enrolment_router = Router(tags=["commerce"], auth=django_auth)


def _request_out(req):
    return {
        "id": req.id,
        "product_type": req.product_type,
        "product_id": req.product_id,
        "title": req.title,
        "price_paise": req.price_paise,
        "status": req.status,
        "created_at": req.created_at,
        "decided_at": req.decided_at,
        "child_id": req.student_id,
        "child_name": req.student.full_name,
    }


def _order_out(order):
    return {
        "id": order.id,
        "number": order.number,
        "title": order.request.title,
        "child_name": order.student.full_name,
        "amount_paise": order.amount_paise,
        "method": order.method,
        "provider": order.provider,
        "status": order.status,
        "paid_at": order.paid_at,
        "refunded_at": order.refunded_at,
    }


@enrolment_router.post("", response={200: EnrolmentRequestOut, 201: EnrolmentRequestOut})
def ask_to_unlock(request, payload: EnrolmentRequestIn):
    """A student asks their parent to unlock a course or programme. Asking again returns the pending request (200)."""
    req, created = services.request_enrolment(request.user, payload.product_type, payload.product_id)
    return (201 if created else 200), _request_out(req)


@student_router.get("/enrolment-requests", response=list[EnrolmentRequestOut], tags=["commerce"])
def my_requests(request):
    return [_request_out(r) for r in request.user.enrolment_requests.select_related("student")[:50]]


@parent_router.get("/requests", response=list[EnrolmentRequestOut], tags=["commerce"])
def parent_requests(request):
    require_parent(request.user)
    return [_request_out(r) for r in services.parent_requests(request.user)]


@parent_router.post("/requests/{request_id}/decline", response=EnrolmentRequestOut, tags=["commerce"])
def decline(request, request_id: UUID):
    require_parent(request.user)
    return _request_out(services.decline(request.user, request_id, ip=client_ip(request)))


@parent_router.post("/requests/{request_id}/pay-demo", response=OrderOut, tags=["commerce"])
def pay_demo(
    request, request_id: UUID, payload: PayDemoIn, idempotency_key: str | None = Header(None, alias="Idempotency-Key")
):
    """Demo checkout: no money moves (D58). Send an Idempotency-Key so a retry never pays twice."""
    require_parent(request.user)
    order = services.pay_demo(
        request.user, request_id, payload.method, idempotency_key=(idempotency_key or "")[:80], ip=client_ip(request)
    )
    return _order_out(order)


@parent_router.get("/payments", response=list[OrderOut], tags=["commerce"])
def payments(request):
    require_parent(request.user)
    return [_order_out(o) for o in services.parent_orders(request.user)[:100]]


@parent_router.get("/payments/{order_id}", response=OrderOut, tags=["commerce"])
def payment(request, order_id: UUID):
    require_parent(request.user)
    return _order_out(services.parent_order(request.user, order_id))
