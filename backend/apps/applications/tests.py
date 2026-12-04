"""Teacher applications (T1, T2, A6; D68): apply, see the status, operations approve with scoped roles or decline."""

import json

from django.test import Client, override_settings

from apps.accounts.models import RoleGrant, User
from apps.core import messaging
from apps.learning.tests import LoopBase
from apps.operations.models import AuditLog

from .models import TeacherApplication

APPLY = {
    "full_name": "Sunita Das",
    "email": "sunita@example.com",
    "password": "Teach-with-us-2026",
    "subjects": ["science"],
    "class_numbers": [8, 7, 8],
    "boards": ["CBSE"],
    "roles": ["author", "batch_teacher"],
    "mode": "centre",
    "city": "Kolkata",
    "qualifications": "M.Sc.",
    "experience": "9 years",
    "sample": "Friction is a push back.",
}


def post(client, path, data):
    return client.post(f"/api/v1{path}", data=json.dumps(data), content_type="application/json")


@override_settings(TUTOR_SIGNUP_OPEN=True, TUTOR_KEEP_MESSAGES=True)
class ApplicationTests(LoopBase):
    def setUp(self):
        messaging.OUTBOX.clear()
        self.applicant = Client()
        ops = User.objects.create_user(email="ops@example.com", password="Ops-pass-2026", account_type="staff")
        RoleGrant.objects.create(user=ops, role=RoleGrant.Role.OPERATIONS)
        self.ops = Client()
        self.ops.force_login(ops, backend="apps.accounts.backends.EmailOrMobileBackend")

    def apply(self, **changes):
        return post(self.applicant, "/auth/signup/teacher", {**APPLY, **changes})

    def test_apply_then_approve_with_scoped_roles(self):
        res = self.apply()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual((res.json()["account_type"], res.json()["roles"]), ("teacher", []))
        mine = self.applicant.get("/api/v1/me/application").json()
        self.assertEqual(
            (mine["status"], mine["class_numbers"], mine["subject_names"]), ("submitted", [7, 8], ["Science"])
        )

        queue = self.ops.get("/api/v1/console/applications").json()
        [app] = queue["applications"]
        self.assertEqual(queue["counts"]["submitted"], 1)
        self.assertEqual(app["contact"], "sunita@example.com")
        grants = [
            {"role": "author", "subject": "science", "class_number": 8},
            {"role": "batch_teacher", "subject": "science", "class_number": 8},
        ]
        res = post(self.ops, f"/console/applications/{app['id']}", {"decision": "approve", "grants": grants})
        self.assertEqual(res.status_code, 200, res.content)
        user = User.objects.get(email="sunita@example.com")
        self.assertEqual(
            sorted(user.role_grants.values_list("role", "subject__slug", "class_level__number")),
            [("author", "science", 8), ("batch_teacher", "science", 8)],
        )
        self.assertIn("approved", messaging.OUTBOX[-1]["text"])
        self.assertTrue(AuditLog.objects.filter(action="teacher.application_approved").exists())
        self.assertEqual(self.applicant.get("/api/v1/me/application").json()["status"], "approved")
        res = post(self.ops, f"/console/applications/{app['id']}", {"decision": "reject", "note": "x"})
        self.assertEqual(res.status_code, 409)  # decided once

    def test_grants_stay_within_what_was_asked(self):
        self.apply()
        app_id = TeacherApplication.objects.get().pk
        for bad in (
            {"role": "author", "subject": "mathematics", "class_number": 8},
            {"role": "author", "subject": "science", "class_number": 11},
        ):
            res = post(self.ops, f"/console/applications/{app_id}", {"decision": "approve", "grants": [bad]})
            self.assertEqual(res.status_code, 400, bad)
        res = post(
            self.ops,
            f"/console/applications/{app_id}",
            {"decision": "approve", "grants": [{"role": "curriculum_lead", "subject": "science"}]},
        )
        self.assertIn(res.status_code, (400, 422))
        self.assertFalse(RoleGrant.objects.filter(user__email="sunita@example.com").exists())

    def test_decline_needs_a_note_the_applicant_reads(self):
        self.apply()
        app_id = TeacherApplication.objects.get().pk
        res = post(self.ops, f"/console/applications/{app_id}", {"decision": "reject"})
        self.assertEqual(res.json()["error"]["code"], "note_required")
        post(
            self.ops, f"/console/applications/{app_id}", {"decision": "reject", "note": "We need Class 9 teachers now."}
        )
        mine = self.applicant.get("/api/v1/me/application").json()
        self.assertEqual((mine["status"], mine["note"]), ("rejected", "We need Class 9 teachers now."))

    def test_unknown_subjects_and_closed_signup_are_refused(self):
        self.assertEqual(self.apply(subjects=["astrology"]).status_code, 400)
        with self.settings(TUTOR_SIGNUP_OPEN=False):
            self.assertEqual(self.apply(email="b@example.com").json()["error"]["code"], "signup_closed")

    def test_only_operations_review(self):
        self.apply()
        teacher = User.objects.get(email="sunita@example.com")
        client = Client()
        client.force_login(teacher, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.assertEqual(client.get("/api/v1/console/applications").status_code, 403)
