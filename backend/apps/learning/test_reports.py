"""Weekly parent report (P7; D66): facts from real rows, the note from the AI service, the name filled in here."""

from datetime import timedelta
from unittest.mock import patch

from django.test import Client
from django.utils import timezone

from apps.accounts.models import GuardianLink, ParentProfile, User
from apps.aiservice.client import AIServiceError
from apps.catalogue.models import Skill

from . import reports
from .models import LessonProgress, MasteryState, WeeklyReport
from .tests import LoopBase


class FakeClient:
    def __init__(self, fail=False):
        self.payloads, self.fail = [], fail

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def weekly_report(self, payload):
        self.payloads.append(payload)
        if self.fail:
            raise AIServiceError("down", status=503)
        return {
            "text": "[child] did well. Keep going, [child]!",
            "provider": "mock",
            "model": "m",
            "prompt_version": "report/v1",
        }


class WeeklyReportTests(LoopBase):
    def setUp(self):
        self.kid, _ = self.make_student()
        self.kid.full_name = "Riya Rao"
        self.kid.save()
        parent = User.objects.create_user(email="mum@example.com", password="Mum-pass-2026", account_type="parent")
        ParentProfile.objects.create(user=parent)
        GuardianLink.objects.create(parent=parent, student=self.kid, relationship="mother")
        self.parent = Client()
        self.parent.force_login(parent, backend="apps.accounts.backends.EmailOrMobileBackend")
        now = timezone.now()
        LessonProgress.objects.create(student=self.kid, lesson=self.lesson1, status="finished", finished_at=now)
        old = LessonProgress.objects.create(student=self.kid, lesson=self.paid_lesson, status="finished")
        LessonProgress.objects.filter(pk=old.pk).update(finished_at=now - timedelta(days=9))  # outside the week
        skills = list(Skill.objects.all()[:2])
        MasteryState.objects.create(student=self.kid, skill=skills[0], level="mastered", evidence_count=3)
        MasteryState.objects.create(student=self.kid, skill=skills[1], level="weak", evidence_count=2)
        self.skills = skills

    def get(self, client):
        with (
            patch("apps.learning.reports.ai.is_configured", return_value=True),
            patch("apps.learning.reports.ai.get_client", return_value=client),
        ):
            return self.parent.get(f"/api/v1/parent/children/{self.kid.pk}/report")

    def test_facts_cover_only_the_last_7_days_and_send_no_name(self):
        client = FakeClient()
        res = self.get(client)
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        self.assertEqual(data["facts"]["lessons_finished"], ["What is data?"])
        self.assertEqual(data["facts"]["active_days"], 1)
        self.assertEqual(data["facts"]["newly_mastered"], [self.skills[0].name])
        self.assertEqual(data["facts"]["needs_practice"], [self.skills[1].name])
        self.assertEqual(data["text"], "Riya did well. Keep going, Riya!")
        self.assertTrue(data["written_by_ai"])
        self.assertNotIn("Riya", str(client.payloads[0]))  # the AI service never sees the name
        self.assertNotIn("example.com", str(client.payloads[0]))

    def test_one_model_call_per_day(self):
        client = FakeClient()
        self.get(client)
        self.get(client)
        self.assertEqual(len(client.payloads), 1)
        self.assertEqual(WeeklyReport.objects.count(), 1)

    def test_a_plain_summary_when_the_ai_fails_and_no_cache(self):
        res = self.get(FakeClient(fail=True))
        data = res.json()
        self.assertFalse(data["written_by_ai"])
        self.assertIn("Riya studied on 1 day and finished 1 lesson.", data["text"])
        self.assertEqual(WeeklyReport.objects.count(), 0)  # next visit tries the AI again

    def test_without_an_ai_service(self):
        with patch("apps.learning.reports.ai.is_configured", return_value=False):
            data = self.parent.get(f"/api/v1/parent/children/{self.kid.pk}/report").json()
        self.assertFalse(data["written_by_ai"])

    def test_another_parent_gets_404(self):
        other = User.objects.create_user(email="x@example.com", password="Other-pass-2026", account_type="parent")
        client = Client()
        client.force_login(other, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.assertEqual(client.get(f"/api/v1/parent/children/{self.kid.pk}/report").status_code, 404)

    def test_period_is_seven_days_ending_today(self):
        start, end = reports.period()
        self.assertEqual((end - start).days, 6)
