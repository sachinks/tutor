"""Live batches (S8, S11, T6, A5, P6; D67): listing rules, enrolment through the demo checkout, seats, the course
that comes with a batch, meeting links, the teacher's roster and attendance."""

import json
from datetime import timedelta

from django.test import Client, override_settings
from django.utils import timezone

from apps.accounts.models import GuardianLink, ParentProfile, RoleGrant, User
from apps.catalogue.models import ClassLevel, Course
from apps.commerce.models import Entitlement
from apps.learning.access import entitled_course_ids
from apps.learning.tests import LoopBase
from apps.operations.models import AuditLog

from .models import Attendance, Batch, Centre, Session


def post(client, path, data=None, method="post"):
    return getattr(client, method)(f"/api/v1{path}", data=json.dumps(data or {}), content_type="application/json")


@override_settings(TUTOR_DEMO_PAYMENTS=True, TUTOR_DEMO_DATA=True)
class BatchTests(LoopBase):
    def setUp(self):
        self.student, self.kid = self.make_student()  # Class 8, Kolkata
        self.parent = User.objects.create_user(email="mum@example.com", password="Mum-pass-2026", account_type="parent")
        self.parent.email_verified_at = timezone.now()
        self.parent.save()
        ParentProfile.objects.create(user=self.parent)
        GuardianLink.objects.create(parent=self.parent, student=self.student, relationship="mother")
        self.mum = Client()
        self.mum.force_login(self.parent, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.teacher = User.objects.create_user(
            email="ravi@example.com", password="Teach-pass-2026", account_type="teacher", full_name="Ravi Kumar"
        )
        RoleGrant.objects.create(user=self.teacher, role=RoleGrant.Role.BATCH_TEACHER)
        self.as_teacher = Client()
        self.as_teacher.force_login(self.teacher, backend="apps.accounts.backends.EmailOrMobileBackend")
        today = timezone.localdate()
        self.batch = Batch.objects.create(
            slug="ai-live",
            title="AI Foundations · Live",
            course=self.course,
            teacher=self.teacher,
            seats=1,
            price_paise=99900,
            schedule="Tue and Thu, 5–6 pm",
            starts_on=today - timedelta(days=7),
            ends_on=today + timedelta(days=30),
            status="published",
        )
        now = timezone.now()
        self.past = Session.objects.create(
            batch=self.batch, starts_at=now - timedelta(days=2), meeting_url="https://meet.example.com/x"
        )
        self.next = Session.objects.create(
            batch=self.batch, starts_at=now + timedelta(days=1), meeting_url="https://meet.example.com/x"
        )

    def enrol(self):
        res = post(self.kid, "/enrolment-requests", {"product_type": "batch", "product_id": str(self.batch.id)})
        self.assertEqual(res.status_code, 201, res.content)
        res = post(self.mum, f"/parent/requests/{res.json()['id']}/pay-demo", {"method": "upi"})
        self.assertEqual(res.status_code, 200, res.content)

    def test_enrolling_opens_the_course_ends_with_the_batch_and_shows_links(self):
        detail = self.kid.get("/api/v1/batches/ai-live").json()
        self.assertFalse(detail["enrolled"])
        self.assertIsNone(detail["upcoming"][0]["meeting_url"])  # not before enrolling
        self.enrol()
        ent = Entitlement.objects.get(student=self.student, product_type="batch")
        self.assertEqual(timezone.localtime(ent.ends_at).date(), self.batch.ends_on + timedelta(days=1))
        self.assertIn(self.course.id, entitled_course_ids(self.student))
        detail = self.kid.get("/api/v1/batches/ai-live").json()
        self.assertTrue(detail["enrolled"])
        self.assertEqual(detail["upcoming"][0]["meeting_url"], "https://meet.example.com/x")
        sessions = self.kid.get("/api/v1/student/sessions").json()
        self.assertEqual([s["id"] for s in sessions], [str(self.next.id)])

    def test_seats_are_checked(self):
        self.enrol()
        other, other_client = self.make_student(email="two@example.com")
        GuardianLink.objects.create(parent=self.parent, student=other, relationship="mother")
        self.assertEqual(self.kid.get("/api/v1/batches").json()[0]["seats_left"], 0)
        res = post(other_client, "/enrolment-requests", {"product_type": "batch", "product_id": str(self.batch.id)})
        self.assertEqual(res.json()["error"]["code"], "batch_full")

    def test_class_and_city_rules(self):
        eight = Course.objects.create(
            subject=self.course.subject,
            class_level=ClassLevel.objects.get(number=9),
            title="Nine",
            slug="nine",
            status="published",
        )
        centre = Centre.objects.create(name="Pune centre", city="Pune", address="FC Road")
        Batch.objects.create(
            slug="nine",
            title="Class 9",
            course=eight,
            teacher=self.teacher,
            price_paise=1,
            schedule="x",
            starts_on=self.batch.starts_on,
            ends_on=self.batch.ends_on,
            status="published",
        )
        Batch.objects.create(
            slug="pune",
            title="Pune",
            course=self.course,
            mode="centre",
            centre=centre,
            teacher=self.teacher,
            price_paise=1,
            schedule="x",
            starts_on=self.batch.starts_on,
            ends_on=self.batch.ends_on,
            status="published",
        )
        slugs = [b["slug"] for b in self.kid.get("/api/v1/batches").json()]
        self.assertEqual(slugs, ["ai-live"])  # not Class 9, not a centre in another city (C5)
        self.assertEqual(len(Client().get("/api/v1/batches").json()), 3)  # logged out: everything published

    def test_teacher_roster_and_attendance(self):
        self.enrol()
        batches = self.as_teacher.get("/api/v1/teach/batches").json()
        self.assertEqual((batches[0]["students"], batches[0]["next_session"]["id"]), (1, str(self.next.id)))
        detail = self.as_teacher.get(f"/api/v1/teach/batches/{self.batch.id}").json()
        self.assertEqual(
            detail["roster"][0],
            {"id": str(self.student.id), "full_name": "Kid Learner", "class_number": 8, "attended": 0},
        )
        self.assertNotIn("email", json.dumps(detail["roster"]))  # names and classes only (T6)

        res = post(
            self.as_teacher,
            f"/teach/sessions/{self.next.id}/attendance",
            {"marks": [{"student_id": str(self.student.id), "status": "present"}]},
            method="put",
        )
        self.assertEqual(res.json()["error"]["code"], "too_early")
        res = post(
            self.as_teacher,
            f"/teach/sessions/{self.past.id}/attendance",
            {"marks": [{"student_id": str(self.student.id), "status": "late"}]},
            method="put",
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()["students"][0]["status"], "late")
        self.past.refresh_from_db()
        self.assertEqual(self.past.status, "done")
        self.assertTrue(AuditLog.objects.filter(action="batch.attendance_marked").exists())

        record = self.mum.get(f"/api/v1/parent/children/{self.student.id}/attendance").json()
        self.assertEqual((record[0]["held"], record[0]["late"]), (1, 1))
        self.assertEqual(self.kid.get("/api/v1/student/attendance").json()[0]["late"], 1)

    def test_only_the_batch_teacher_marks_and_only_roster_students(self):
        self.enrol()
        stranger = User.objects.create_user(
            email="other@example.com", password="Teach-pass-2026", account_type="teacher"
        )
        RoleGrant.objects.create(user=stranger, role=RoleGrant.Role.BATCH_TEACHER)
        client = Client()
        client.force_login(stranger, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.assertEqual(client.get(f"/api/v1/teach/batches/{self.batch.id}").status_code, 404)
        self.assertEqual(self.kid.get("/api/v1/teach/batches").status_code, 403)
        outsider, _ = self.make_student(email="out@example.com")
        res = post(
            self.as_teacher,
            f"/teach/sessions/{self.past.id}/attendance",
            {"marks": [{"student_id": str(outsider.id), "status": "present"}]},
            method="put",
        )
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Attendance.objects.exists())

    def test_a_finished_batch_is_hidden_and_cannot_be_joined(self):
        self.batch.ends_on = timezone.localdate() - timedelta(days=1)
        self.batch.save()
        self.assertEqual(self.kid.get("/api/v1/batches").json(), [])
        res = post(self.kid, "/enrolment-requests", {"product_type": "batch", "product_id": str(self.batch.id)})
        self.assertEqual(res.status_code, 404)
