"""Admin console home (A1, A10; D63): who may see it, what each role sees, and that the numbers count real rows."""

from django.test import Client
from django.utils import timezone

from apps.accounts.models import RoleGrant, User
from apps.commerce.models import EnrolmentRequest, Entitlement, Order
from apps.learning.models import LessonProgress
from apps.learning.tests import LoopBase

Role = RoleGrant.Role


class ConsoleHomeTests(LoopBase):
    def staff(self, email, role):
        user = User.objects.create_user(
            email=email, password="Console-pass-2026", full_name="Staff", account_type="staff"
        )
        RoleGrant.objects.create(user=user, role=role)
        client = Client()
        client.force_login(user, backend="apps.accounts.backends.EmailOrMobileBackend")
        return client

    def test_students_parents_and_authors_are_refused(self):
        _, student = self.make_student()
        self.assertEqual(student.get("/api/v1/console/home").status_code, 403)
        author = self.staff("author@example.com", Role.AUTHOR)
        self.assertEqual(author.get("/api/v1/console/home").status_code, 403)
        self.assertEqual(Client().get("/api/v1/console/home").status_code, 401)

    def test_numbers_count_real_activity(self):
        kid, _ = self.make_student()
        self.make_student(status="awaiting_consent", email="waiting@example.com")
        LessonProgress.objects.create(student=kid, lesson=self.lesson1, status="finished", finished_at=timezone.now())
        Entitlement.objects.create(student=kid, product_type="course", product_id=self.course.id, source="admin_grant")
        parent = User.objects.create_user(email="mum@example.com", password="Mum-pass-2026", account_type="parent")
        req = EnrolmentRequest.objects.create(
            student=kid, product_type="course", product_id=self.course.id, title="AI", price_paise=49900, status="paid"
        )
        Order.objects.create(number="T-1", request=req, parent=parent, student=kid, amount_paise=49900, method="upi")

        data = self.staff("ops@example.com", Role.OPERATIONS).get("/api/v1/console/home").json()
        n = data["numbers"]
        self.assertEqual((n["students_active"], n["students_awaiting"], n["parents"]), (1, 1, 1))
        self.assertEqual((n["learners_7d"], n["lessons_finished_7d"], n["enrolments"]), (1, 1, 1))
        self.assertEqual((n["revenue_30d_paise"], n["paid_orders_30d"]), (49900, 1))
        self.assertEqual(len(data["activity"]["days"]), 14)
        self.assertEqual(data["activity"]["lessons_finished"][-1], 1)  # today, IST
        ai = next(c for c in data["courses"] if c["slug"] == "ai-foundations")
        self.assertEqual((ai["enrolled"], ai["lessons_finished_7d"]), (1, 1))
        keys = {q["key"] for q in data["queues"]}
        self.assertIn("safety", keys)
        self.assertNotIn("content_review", keys)  # operations don't publish

    def test_a_curriculum_lead_sees_content_queues_but_no_money(self):
        data = self.staff("lead@example.com", Role.CURRICULUM_LEAD).get("/api/v1/console/home").json()
        self.assertIsNone(data["numbers"]["revenue_30d_paise"])
        self.assertEqual({q["key"] for q in data["queues"]}, {"content_review", "content_publish"})

    def test_a_super_admin_sees_every_queue(self):
        data = self.staff("boss@example.com", Role.SUPER_ADMIN).get("/api/v1/console/home").json()
        self.assertEqual(data["roles"], ["super_admin"])
        self.assertEqual(len(data["queues"]), 5)
        self.assertIsNotNone(data["numbers"]["revenue_30d_paise"])
