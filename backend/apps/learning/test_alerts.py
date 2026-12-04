"""Parent alerts on the home page (P3; D65)."""

from datetime import timedelta

from django.test import Client
from django.utils import timezone

from apps.accounts.models import GuardianLink, ParentProfile, User
from apps.catalogue.models import Skill
from apps.content.services import published_version
from apps.tutor.models import SafetyFlag, TutorConversation

from .models import LessonProgress, MasteryState
from .tests import LoopBase


class ParentAlertTests(LoopBase):
    def setUp(self):
        self.parent = User.objects.create_user(
            email="mum@example.com", password="Mum-pass-2026", account_type="parent", full_name="Mum"
        )
        self.parent.email_verified_at = timezone.now()
        self.parent.save()
        ParentProfile.objects.create(user=self.parent)
        self.client_ = Client()
        self.client_.force_login(self.parent, backend="apps.accounts.backends.EmailOrMobileBackend")

    def child(self, email, status="active", name="Riya Rao"):
        user, _ = self.make_student(status=status, email=email)
        user.full_name = name
        user.save()
        GuardianLink.objects.create(parent=self.parent, student=user, relationship="mother")
        return user

    def alerts(self):
        res = self.client_.get("/api/v1/parent/alerts")
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    def test_nothing_to_say_for_a_new_active_child(self):
        self.child("riya@example.com")
        self.assertEqual(self.alerts(), [])

    def test_safety_comes_first_and_goes_when_the_flag_is_closed(self):
        kid = self.child("riya@example.com")
        self.child("tara@example.com", status="awaiting_consent", name="Tara Rao")
        chat = TutorConversation.objects.create(
            student=kid, lesson=self.lesson1, content_version_id=published_version(self.lesson1).pk
        )
        flag = SafetyFlag.objects.create(
            conversation=chat, stage="input", category="bullying", severity="high", parent_visible=True
        )
        kinds = [a["kind"] for a in self.alerts()]
        self.assertEqual(kinds, ["safety", "waiting"])
        self.assertTrue(self.alerts()[0]["href"].endswith("#ai-tutor"))
        flag.status = "closed"
        flag.save()
        self.assertEqual([a["kind"] for a in self.alerts()], ["waiting"])

    def test_inactive_and_weak_skills(self):
        kid = self.child("riya@example.com")
        old = timezone.now() - timedelta(days=10)
        LessonProgress.objects.create(student=kid, lesson=self.lesson1, status="finished", finished_at=old)
        LessonProgress.objects.filter(student=kid).update(first_opened_at=old)
        for skill in Skill.objects.all()[:2]:
            MasteryState.objects.create(student=kid, skill=skill, level="weak", evidence_count=2)
        alerts = self.alerts()
        self.assertEqual([a["kind"] for a in alerts], ["inactive", "weak"])
        self.assertEqual(alerts[0]["title"], "Riya hasn't studied for 10 days")

    def test_students_cannot_ask(self):
        _, student = self.make_student(email="kid2@example.com")
        self.assertEqual(student.get("/api/v1/parent/alerts").status_code, 403)
