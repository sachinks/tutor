"""Parents' and operations' view of tutor chats (D13, D40, A8; D64)."""

from django.test import Client

from apps.accounts.models import GuardianLink, RoleGrant, User
from apps.operations.models import AuditLog

from .models import SafetyFlag, TutorMessage
from .tests import TutorBase


class OversightBase(TutorBase):
    def setUp(self):
        super().setUp()
        self.parent = User.objects.create_user(email="mum@example.com", password="Mum-pass-2026", account_type="parent")
        GuardianLink.objects.create(parent=self.parent, student=self.student, relationship="mother")
        self.as_parent = Client()
        self.as_parent.force_login(self.parent, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.quiet = self.conversation()
        TutorMessage.objects.create(conversation=self.quiet, role="student", text="What is a table?")
        TutorMessage.objects.create(conversation=self.quiet, role="tutor", text="Rows and columns.")
        self.loud = self.conversation()
        said = TutorMessage.objects.create(conversation=self.loud, role="student", text="they bully me at school")
        TutorMessage.objects.create(conversation=self.loud, role="tutor", text="Please tell an adult you trust.")
        self.flag = SafetyFlag.objects.create(
            conversation=self.loud,
            message=said,
            stage="input",
            category="bullying",
            severity="high",
            parent_visible=True,
        )

    def staff(self, role):
        user = User.objects.create_user(email=f"{role}@example.com", password="Staff-pass-2026", account_type="staff")
        RoleGrant.objects.create(user=user, role=role)
        client = Client()
        client.force_login(user, backend="apps.accounts.backends.EmailOrMobileBackend")
        return user, client


class ParentViewTests(OversightBase):
    def test_topics_without_text_and_the_flagged_chat_in_full(self):
        res = self.as_parent.get(f"/api/v1/parent/children/{self.student.pk}/tutor")
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        self.assertEqual(data["topics"][0]["questions"], 2)  # both chats are on the same lesson
        self.assertNotIn("What is a table?", res.content.decode())  # an ordinary chat's text never reaches the parent
        [chat] = data["flagged"]
        self.assertEqual(chat["categories"], ["Bullying"])
        self.assertEqual([m["text"] for m in chat["messages"]][0], "they bully me at school")
        self.assertTrue(chat["messages"][0]["flagged"])
        self.assertTrue(AuditLog.objects.filter(action="tutor.flagged_chat_viewed_by_parent").exists())

    def test_medium_flags_stay_with_operations(self):
        self.flag.severity, self.flag.parent_visible = "medium", False
        self.flag.save()
        data = self.as_parent.get(f"/api/v1/parent/children/{self.student.pk}/tutor").json()
        self.assertEqual(data["flagged"], [])

    def test_another_parent_gets_404(self):
        other = User.objects.create_user(email="other@example.com", password="Other-pass-2026", account_type="parent")
        client = Client()
        client.force_login(other, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.assertEqual(client.get(f"/api/v1/parent/children/{self.student.pk}/tutor").status_code, 404)


class SafetyQueueTests(OversightBase):
    def test_operations_review_then_close_with_a_note(self):
        ops, client = self.staff(RoleGrant.Role.OPERATIONS)
        queue = client.get("/api/v1/console/safety").json()
        self.assertEqual(queue["counts"]["open"], 1)
        self.assertEqual(queue["flags"][0]["category_label"], "Bullying")

        detail = client.get(f"/api/v1/console/safety/{self.flag.pk}").json()
        self.assertEqual(len(detail["messages"]), 2)
        self.assertTrue(AuditLog.objects.filter(action="tutor.flagged_chat_viewed", actor=ops).exists())

        res = client.post(
            f"/api/v1/console/safety/{self.flag.pk}", {"status": "closed"}, content_type="application/json"
        )
        self.assertEqual(res.json()["error"]["code"], "note_required")
        res = client.post(
            f"/api/v1/console/safety/{self.flag.pk}",
            {"status": "reviewed", "note": "Called the parent; school informed."},
            content_type="application/json",
        )
        self.assertEqual(res.json()["status"], "reviewed")
        res = client.post(
            f"/api/v1/console/safety/{self.flag.pk}", {"status": "closed"}, content_type="application/json"
        )
        self.assertEqual(res.status_code, 200, res.content)
        self.flag.refresh_from_db()
        self.assertEqual((self.flag.status, self.flag.reviewed_by), ("closed", ops))
        self.assertIsNotNone(self.flag.closed_at)
        self.assertEqual(AuditLog.objects.filter(action="tutor.flag_updated").count(), 2)
        self.assertEqual(client.get("/api/v1/console/safety?status=closed").json()["counts"]["closed"], 1)

    def test_leads_teachers_and_parents_cannot_open_the_queue(self):
        _, lead = self.staff(RoleGrant.Role.CURRICULUM_LEAD)
        self.assertEqual(lead.get("/api/v1/console/safety").status_code, 403)
        self.assertEqual(self.as_parent.get(f"/api/v1/console/safety/{self.flag.pk}").status_code, 403)

    def test_a_bad_status_is_refused(self):
        _, client = self.staff(RoleGrant.Role.SUPER_ADMIN)
        self.assertEqual(client.get("/api/v1/console/safety?status=lost").status_code, 400)
        res = client.post(f"/api/v1/console/safety/{self.flag.pk}", {"status": "open"}, content_type="application/json")
        self.assertIn(res.status_code, (400, 422))
