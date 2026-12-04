"""Enrolment requests and the demo checkout (S7, P4, P5; D58). Every rule lives here; the API only calls it."""

import secrets

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import GuardianLink
from apps.catalogue.models import Course, Programme, PublishStatus
from apps.core import messaging
from apps.core.errors import ApiError
from apps.learning.access import entitled_course_ids, require_active_student
from apps.operations import audit

from .models import EnrolmentRequest, Entitlement, Order

PRODUCTS = {"course": Course, "programme": Programme}


def _batch_model():
    from apps.batches.models import Batch  # batches depends on commerce (entitlements), so import late

    return Batch


def demo_payments_on() -> bool:
    """The demo checkout needs both switches: a real deployment without demo data can never take a fake payment."""
    return bool(settings.TUTOR_DEMO_PAYMENTS and settings.TUTOR_DEMO_DATA)


def _product(product_type: str, product_id):
    model = _batch_model() if product_type == "batch" else PRODUCTS.get(product_type)
    product = model.objects.filter(pk=product_id, status=PublishStatus.PUBLISHED).first() if model else None
    if product is not None and product_type == "batch" and product.ends_on < timezone.localdate():
        product = None  # a finished batch can't be joined
    if not product:
        raise ApiError(404, "not_found", "Course not found.")
    return product


def _already_has(student, product_type, product) -> bool:
    if product_type == "course":
        return product.pk in entitled_course_ids(student)
    return Entitlement.active_for(student).filter(product_type=product_type, product_id=product.pk).exists()


def _parents_of(student):
    return [link.parent for link in GuardianLink.objects.filter(student=student, ended_at__isnull=True)]


def _tell_parents(student, text):
    for parent in _parents_of(student):
        contact = parent.mobile or parent.email
        if contact:
            messaging.send("email" if "@" in contact else "sms", contact, text)


@transaction.atomic
def request_enrolment(student, product_type: str, product_id):
    """The student asks their parent to unlock a course or programme. Asking twice returns the same request."""
    require_active_student(student)
    product = _product(product_type, product_id)
    if product.price_paise <= 0:
        raise ApiError(409, "conflict", "This is free: there's nothing to unlock.")
    if _already_has(student, product_type, product):
        raise ApiError(409, "already_enrolled", "You already have this.")
    if product_type == "batch":
        from apps.batches.services import require_seat

        require_seat(product)
    if not _parents_of(student):
        raise ApiError(409, "conflict", "Your account has no parent linked yet.")
    existing = EnrolmentRequest.objects.filter(
        student=student, product_type=product_type, product_id=product.pk, status=EnrolmentRequest.Status.PENDING
    ).first()
    if existing:
        return existing, False
    try:
        with transaction.atomic():
            req = EnrolmentRequest.objects.create(
                student=student,
                product_type=product_type,
                product_id=product.pk,
                title=product.title,
                price_paise=product.price_paise,
            )
    except IntegrityError:  # a double tap raced the first request
        return EnrolmentRequest.objects.get(
            student=student, product_type=product_type, product_id=product.pk, status=EnrolmentRequest.Status.PENDING
        ), False
    _tell_parents(
        student,
        f"{student.get_short_name()} asked you to unlock {product.title} on TUTOR. "
        f"Review it here: {settings.FRONTEND_URL}/home",
    )
    return req, True


def _request_for_parent(parent, request_id, lock=False):
    qs = EnrolmentRequest.objects.select_related("student")
    if lock:
        qs = qs.select_for_update()
    req = qs.filter(pk=request_id).first()
    if not req or parent not in _parents_of(req.student):
        raise ApiError(404, "not_found", "Request not found.")
    return req


def parent_requests(parent):
    """Requests from the parent's children: pending first, then the last few decided ones."""
    children = GuardianLink.objects.filter(parent=parent, ended_at__isnull=True).values("student_id")
    qs = EnrolmentRequest.objects.filter(student_id__in=children).select_related("student")
    pending = list(qs.filter(status=EnrolmentRequest.Status.PENDING))
    decided = list(qs.exclude(status=EnrolmentRequest.Status.PENDING)[:10])
    return pending + decided


@transaction.atomic
def decline(parent, request_id, ip=None):
    req = _request_for_parent(parent, request_id, lock=True)
    if req.status != EnrolmentRequest.Status.PENDING:
        raise ApiError(409, "conflict", "This request was already answered.")
    req.status, req.decided_at, req.decided_by = EnrolmentRequest.Status.DECLINED, timezone.now(), parent
    req.save(update_fields=["status", "decided_at", "decided_by"])
    audit.record(parent, "enrolment.declined", req, ip=ip)
    return req


def _receipt_number() -> str:
    return f"TUT-{timezone.localdate():%Y%m%d}-{secrets.token_hex(3).upper()}"


@transaction.atomic
def pay_demo(parent, request_id, method: str, idempotency_key: str | None = None, ip=None):
    """The demo checkout (D58): no money moves. Same key twice = the same order, never a second charge."""
    if not demo_payments_on():
        raise ApiError(403, "payments_unavailable", "Payments aren't available here yet.")
    if idempotency_key:
        done = Order.objects.filter(idempotency_key=idempotency_key, parent=parent).first()
        if done:
            return done
    req = _request_for_parent(parent, request_id, lock=True)
    if req.status == EnrolmentRequest.Status.PAID:
        return req.order
    if req.status != EnrolmentRequest.Status.PENDING:
        raise ApiError(409, "conflict", "This request was already answered.")
    if method not in Order.Method.values:
        raise ApiError(400, "validation_error", "Choose how to pay.", {"method": "required"})
    ends_at = None
    if req.product_type == "batch":
        from apps.batches.services import end_of, require_seat

        batch = _batch_model().objects.select_for_update().filter(pk=req.product_id).first()
        if batch is None:
            raise ApiError(409, "conflict", "This batch is no longer available.")
        require_seat(batch)  # seats are counted again at payment: the last seat may have gone since the request
        ends_at = end_of(batch)  # batch access ends with the batch (C7)
    order = Order.objects.create(
        number=_receipt_number(),
        request=req,
        parent=parent,
        student=req.student,
        amount_paise=req.price_paise,
        method=method,
        idempotency_key=idempotency_key or None,
    )
    Entitlement.objects.create(
        student=req.student,
        product_type=req.product_type,
        product_id=req.product_id,
        source="demo_payment",
        order=order,
        ends_at=ends_at,
    )
    req.status, req.decided_at, req.decided_by = EnrolmentRequest.Status.PAID, timezone.now(), parent
    req.save(update_fields=["status", "decided_at", "decided_by"])
    audit.record(parent, "order.paid", order, after={"amount_paise": order.amount_paise, "provider": "demo"}, ip=ip)
    return order


def parent_orders(parent):
    return Order.objects.filter(parent=parent).select_related("request", "student")


def parent_order(parent, order_id):
    order = parent_orders(parent).filter(pk=order_id).first()
    if not order:
        raise ApiError(404, "not_found", "Payment not found.")
    return order


@transaction.atomic
def refund(order, by, reason: str, ip=None):
    """Operations refund an order (A7, manual in v1): access ends at once."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status == Order.Status.REFUNDED:
        return order
    now = timezone.now()
    order.status, order.refunded_at, order.refund_reason = Order.Status.REFUNDED, now, reason[:200]
    order.save(update_fields=["status", "refunded_at", "refund_reason"])
    order.entitlements.filter(revoked_at__isnull=True).update(revoked_at=now, revoke_reason=f"Refunded: {reason}"[:200])
    audit.record(by, "order.refunded", order, after={"reason": reason}, ip=ip)
    return order
