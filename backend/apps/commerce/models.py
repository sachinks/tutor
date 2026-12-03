"""Commerce (DATA_MODEL.md §10). Entitlement is the single source of truth for access (C6).

Enrolment requests and orders follow journeys S7, P4 and P5. Until the Razorpay step, an order is paid only through the
demo checkout (D58): it moves no money and works only where TUTOR_DEMO_PAYMENTS and TUTOR_DEMO_DATA are both on."""

import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

# Server clocks are never perfectly in step (several web workers or hosts; WSL2 even steps its clock back slightly when
# it resyncs). An entitlement created "now" on one clock must count at once on another, so a start up to this far in
# the future already counts. Only the start gets this allowance; ends and revocations are exact.
CLOCK_SKEW_ALLOWANCE = timedelta(seconds=5)


class Entitlement(models.Model):
    class ProductType(models.TextChoices):
        COURSE = "course", "Course"
        PROGRAMME = "programme", "Programme"
        BATCH = "batch", "Batch"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="entitlements")
    product_type = models.CharField(max_length=10, choices=ProductType.choices)
    product_id = models.UUIDField()
    source = models.CharField(max_length=20, default="admin_grant", help_text="admin_grant | payment | demo_payment")
    order = models.ForeignKey(
        "commerce.Order", null=True, blank=True, on_delete=models.SET_NULL, related_name="entitlements"
    )
    starts_at = models.DateTimeField(default=timezone.now)
    ends_at = models.DateTimeField(null=True, blank=True, help_text="Empty = no end (recorded courses, C7).")
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoke_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["student", "product_type", "product_id"])]

    def __str__(self):
        return f"{self.student} → {self.product_type}:{self.product_id}"

    @classmethod
    def active_for(cls, student):
        now = timezone.now()
        return cls.objects.filter(
            student=student, revoked_at__isnull=True, starts_at__lte=now + CLOCK_SKEW_ALLOWANCE
        ).filter(Q(ends_at__isnull=True) | Q(ends_at__gt=now))


class EnrolmentRequest(models.Model):
    """A student asks a parent to unlock a course or programme (S7). The parent pays or declines (P4)."""

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for the parent"
        PAID = "paid", "Paid"
        DECLINED = "declined", "Declined"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="enrolment_requests")
    product_type = models.CharField(max_length=10, choices=Entitlement.ProductType.choices)
    product_id = models.UUIDField()
    title = models.CharField(max_length=150, help_text="The product's title when asked (kept if it is renamed).")
    price_paise = models.PositiveIntegerField(help_text="The price when asked; the order charges this.")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "product_type", "product_id"],
                condition=Q(status="pending"),
                name="one_pending_request_per_product",
            )
        ]

    def __str__(self):
        return f"{self.student} asks for {self.title} ({self.status})"


class Order(models.Model):
    """One payment for one enrolment request (P4, P5). `provider` is "demo" until Razorpay (D58)."""

    class Status(models.TextChoices):
        PAID = "paid", "Paid"
        REFUNDED = "refunded", "Refunded"

    class Method(models.TextChoices):
        UPI = "upi", "UPI"
        CARD = "card", "Card"
        NETBANKING = "netbanking", "Netbanking"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    number = models.CharField(max_length=24, unique=True, help_text="Receipt number shown to the parent.")
    request = models.OneToOneField(EnrolmentRequest, on_delete=models.PROTECT, related_name="order")
    parent = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    amount_paise = models.PositiveIntegerField()
    method = models.CharField(max_length=12, choices=Method.choices)
    provider = models.CharField(max_length=20, default="demo")
    idempotency_key = models.CharField(max_length=80, null=True, blank=True, unique=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PAID)
    paid_at = models.DateTimeField(default=timezone.now)
    refunded_at = models.DateTimeField(null=True, blank=True)
    refund_reason = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["-paid_at"]

    def __str__(self):
        return f"{self.number} · {self.request.title} · {self.status}"
