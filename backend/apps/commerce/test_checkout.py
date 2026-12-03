"""Enrolment requests and the demo checkout (S7, P4, P5, A7; D58)."""

import json

from django.test import Client, override_settings
from django.utils import timezone

from apps.accounts.models import GuardianLink, ParentProfile, User
from apps.core import messaging
from apps.learning.access import entitled_course_ids
from apps.learning.tests import LoopBase
from apps.operations.models import AuditLog

from . import services
from .models import EnrolmentRequest, Entitlement, Order


def post(client, path, data=None, **headers):
    return client.post(f"/api/v1{path}", data=json.dumps(data or {}), content_type="application/json", **headers)


@override_settings(TUTOR_DEMO_PAYMENTS=True, TUTOR_DEMO_DATA=True, TUTOR_KEEP_MESSAGES=True)
class CheckoutTests(LoopBase):
    def setUp(self):
        messaging.OUTBOX.clear()
        self.student, self.kid = self.make_student()
        self.parent, self.mum = self.make_parent("mum@example.com")
        GuardianLink.objects.create(parent=self.parent, student=self.student, relationship="mother")

    def make_parent(self, email):
        user = User.objects.create_user(
            email=email, password="Parent-pass-2026", full_name="Mita Sen", account_type="parent"
        )
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at"])
        ParentProfile.objects.create(user=user)
        client = Client()
        client.force_login(user, backend="apps.accounts.backends.EmailOrMobileBackend")
        return user, client

    def ask(self):
        return post(self.kid, "/enrolment-requests", {"product_type": "course", "product_id": str(self.course.id)})

    def pay(self, request_id, client=None, key=None, method="upi"):
        headers = {"HTTP_IDEMPOTENCY_KEY": key} if key else {}
        return post(client or self.mum, f"/parent/requests/{request_id}/pay-demo", {"method": method}, **headers)

    def test_student_asks_parent_pays_and_the_course_opens(self):
        self.assertEqual(self.kid.get(f"/api/v1/lessons/{self.paid_lesson.id}").json()["error"]["code"], "not_entitled")
        res = self.ask()
        self.assertEqual(res.status_code, 201, res.content)
        req = res.json()
        self.assertEqual((req["status"], req["price_paise"], req["title"]), ("pending", 49900, "AI Foundations"))
        self.assertIn("asked you to unlock AI Foundations", messaging.OUTBOX[-1]["text"])
        self.assertEqual(self.ask().status_code, 200)  # asking again: the same request
        self.assertEqual(EnrolmentRequest.objects.count(), 1)

        pending = self.mum.get("/api/v1/parent/requests").json()
        self.assertEqual([(r["id"], r["child_name"]) for r in pending], [(req["id"], "Kid Learner")])

        res = self.pay(req["id"], key="k-1")
        self.assertEqual(res.status_code, 200, res.content)
        order = res.json()
        self.assertEqual((order["status"], order["amount_paise"], order["provider"]), ("paid", 49900, "demo"))
        self.assertTrue(order["number"].startswith("TUT-"))
        self.assertTrue(Entitlement.objects.filter(student=self.student, source="demo_payment").exists())
        self.assertTrue(AuditLog.objects.filter(action="order.paid").exists())
        self.assertIn(self.course.id, entitled_course_ids(self.student))
        self.assertEqual(self.kid.get("/api/v1/student/enrolment-requests").json()[0]["status"], "paid")

        # A retry (same key) or a second tap never pays twice.
        self.assertEqual(self.pay(req["id"], key="k-1").json()["id"], order["id"])
        self.assertEqual(self.pay(req["id"], key="k-2").json()["id"], order["id"])
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(self.ask().json()["error"]["code"], "already_enrolled")

        payments = self.mum.get("/api/v1/parent/payments").json()
        self.assertEqual([p["number"] for p in payments], [order["number"]])
        self.assertEqual(self.mum.get(f"/api/v1/parent/payments/{order['id']}").json()["title"], "AI Foundations")

    def test_decline(self):
        req = self.ask().json()
        res = post(self.mum, f"/parent/requests/{req['id']}/decline")
        self.assertEqual(res.json()["status"], "declined")
        self.assertEqual(self.pay(req["id"]).json()["error"]["code"], "conflict")
        self.assertEqual(self.ask().status_code, 201)  # the child may ask again later

    def test_only_the_childs_parent_sees_and_pays(self):
        req = self.ask().json()
        _, stranger = self.make_parent("other@example.com")
        self.assertEqual(stranger.get("/api/v1/parent/requests").json(), [])
        self.assertEqual(self.pay(req["id"], client=stranger).status_code, 404)
        self.assertEqual(post(stranger, f"/parent/requests/{req['id']}/decline").status_code, 404)
        order = self.pay(req["id"]).json()
        self.assertEqual(stranger.get(f"/api/v1/parent/payments/{order['id']}").status_code, 404)
        self.assertEqual(self.kid.get("/api/v1/parent/requests").status_code, 403)  # a student isn't a parent

    def test_no_fake_payments_where_demo_payments_or_demo_data_are_off(self):
        req = self.ask().json()
        for flags in ({"TUTOR_DEMO_PAYMENTS": False}, {"TUTOR_DEMO_DATA": False}):
            with self.subTest(**flags), override_settings(**flags):
                res = self.pay(req["id"])
                self.assertEqual(res.status_code, 403)
                self.assertEqual(res.json()["error"]["code"], "payments_unavailable")
                self.assertFalse(Client().get("/api/v1/site").json()["demo_payments"])
        self.assertFalse(Order.objects.exists())

    def test_a_refund_ends_access_at_once(self):
        order = Order.objects.get(pk=self.pay(self.ask().json()["id"]).json()["id"])
        services.refund(order, None, "Changed mind")
        order.refresh_from_db()
        self.assertEqual(order.status, "refunded")
        self.assertEqual(self.kid.get(f"/api/v1/lessons/{self.paid_lesson.id}").json()["error"]["code"], "not_entitled")
        self.assertEqual(self.mum.get("/api/v1/parent/payments").json()[0]["status"], "refunded")

    def test_nothing_to_unlock_or_nobody_to_ask(self):
        self.course.price_paise = 0
        self.course.save(update_fields=["price_paise"])
        self.assertEqual(self.ask().status_code, 409)
        self.course.price_paise = 49900
        self.course.save(update_fields=["price_paise"])
        GuardianLink.objects.all().update(ended_at=timezone.now())
        self.assertEqual(self.ask().status_code, 409)
        _, waiting = self.make_student(status="awaiting_consent", email="wait@example.com")
        res = post(waiting, "/enrolment-requests", {"product_type": "course", "product_id": str(self.course.id)})
        self.assertEqual(res.json()["error"]["code"], "consent_required")
