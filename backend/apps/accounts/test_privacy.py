"""A child's data: export, deletion after 30 days or at once, and what stays (P8; M5; D69)."""

import json
from datetime import timedelta

from django.core.management import call_command
from django.test import Client
from django.utils import timezone

from apps.accounts.models import ConsentRecord, ConsentText, GuardianLink, ParentProfile, StudentProfile, User
from apps.learning.models import LessonProgress
from apps.learning.tests import LoopBase
from apps.operations.models import AuditLog
from apps.tutor.models import TutorConversation

from . import privacy


class PrivacyTests(LoopBase):
    def setUp(self):
        call_command("seed_consent", verbosity=0)
        self.kid, _ = self.make_student()
        self.kid.full_name = "Riya Rao"
        self.kid.save()
        self.parent = User.objects.create_user(email="mum@example.com", password="Mum-pass-2026", account_type="parent")
        ParentProfile.objects.create(user=self.parent)
        link = GuardianLink.objects.create(parent=self.parent, student=self.kid, relationship="mother")
        ConsentRecord.objects.create(guardian_link=link, consent_text=ConsentText.current())
        self.mum = Client()
        self.mum.force_login(self.parent, backend="apps.accounts.backends.EmailOrMobileBackend")
        LessonProgress.objects.create(
            student=self.kid, lesson=self.lesson1, status="finished", finished_at=timezone.now()
        )
        from apps.content.services import published_version

        TutorConversation.objects.create(
            student=self.kid, lesson=self.lesson1, content_version_id=published_version(self.lesson1).pk
        )

    def delete(self, **body):
        return self.mum.post(
            f"/api/v1/parent/children/{self.kid.pk}/delete", data=json.dumps(body), content_type="application/json"
        )

    def test_export_has_the_record_and_is_audited(self):
        res = self.mum.get(f"/api/v1/parent/children/{self.kid.pk}/export")
        self.assertEqual(res.status_code, 200)
        self.assertIn("attachment", res["Content-Disposition"])
        data = json.loads(res.content)
        self.assertEqual(data["child"]["full_name"], "Riya Rao")
        self.assertEqual(data["lessons"][0]["status"], "finished")
        self.assertEqual(len(data["consents"]), 1)
        self.assertIn("topics", data["tutor"])
        self.assertTrue(AuditLog.objects.filter(action="child.data_exported").exists())

    def test_deletion_pauses_now_and_deletes_after_30_days(self):
        self.assertEqual(self.delete(confirm="Wrong").status_code, 400)
        res = self.delete(confirm="riya")
        self.assertEqual(res.status_code, 200, res.content)
        when = res.json()["deletes_on"]
        self.assertEqual(when, (timezone.localdate() + timedelta(days=30)).isoformat())
        self.assertEqual(StudentProfile.objects.get(user=self.kid).status, "paused")
        progress = self.mum.get(f"/api/v1/parent/children/{self.kid.pk}/progress").json()
        self.assertEqual(progress["deletes_on"], when)

        self.assertEqual(privacy.purge_due(), 0)  # not yet
        ConsentRecord.objects.update(withdrawn_at=timezone.now() - timedelta(days=31))
        call_command("purge_children", verbosity=0)
        self.kid.refresh_from_db()
        self.assertEqual((self.kid.full_name, self.kid.mobile, self.kid.is_active), ("Deleted student", None, False))
        self.assertFalse(self.kid.has_usable_password())
        self.assertFalse(LessonProgress.objects.filter(student=self.kid).exists())
        self.assertFalse(TutorConversation.objects.filter(student=self.kid).exists())
        self.assertEqual(ConsentRecord.objects.count(), 1)  # proof of consent stays
        self.assertTrue(AuditLog.objects.filter(action="child.data_deleted").exists())
        self.assertEqual(self.mum.get(f"/api/v1/parent/children/{self.kid.pk}/progress").status_code, 404)

    def test_restoring_consent_cancels_the_deletion(self):
        self.delete(confirm="Riya")
        ConsentRecord.objects.update(withdrawn_at=timezone.now() - timedelta(days=10))
        ConsentRecord.objects.create(guardian_link=GuardianLink.objects.get(), consent_text=ConsentText.current())
        StudentProfile.objects.filter(user=self.kid).update(status="active")
        self.assertIsNone(privacy.deletes_on(self.kid))
        self.assertEqual(privacy.purge_due(), 0)

    def test_delete_now(self):
        res = self.delete(confirm="Riya", now=True)
        self.assertEqual(res.json(), {"deleted": True, "deletes_on": None})
        self.kid.refresh_from_db()
        self.assertIsNotNone(self.kid.deleted_at)

    def test_never_approved_children_go_after_30_days(self):
        waiting, _ = self.make_student(status="awaiting_consent", email="wait@example.com")
        StudentProfile.objects.filter(user=waiting).update(awaiting_since=timezone.now() - timedelta(days=31))
        self.assertEqual(privacy.purge_due(dry_run=True), 1)
        self.assertEqual(privacy.purge_due(), 1)

    def test_another_parent_cannot_export_or_delete(self):
        other = User.objects.create_user(email="o@example.com", password="Other-pass-2026", account_type="parent")
        client = Client()
        client.force_login(other, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.assertEqual(client.get(f"/api/v1/parent/children/{self.kid.pk}/export").status_code, 404)
