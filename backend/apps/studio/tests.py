"""The content studio (T3–T5, A4; D62): author → reviewer → curriculum lead, with roles scoped by subject."""

import json
from unittest.mock import patch

from django.test import Client

from apps.accounts.models import RoleGrant, User
from apps.catalogue.models import Subject
from apps.content.models import ContentVersion
from apps.learning.tests import LoopBase
from apps.operations.models import AuditLog

Role = RoleGrant.Role
CHECKED = [True, True, True, True]


def call(client, method, path, data=None):
    fn = getattr(client, method)
    return fn(f"/api/v1/studio{path}", data=json.dumps(data or {}), content_type="application/json")


class StudioTests(LoopBase):
    def setUp(self):
        subject = self.course.subject
        self.author, self.as_author = self.person("author@example.com", Role.AUTHOR, subject)
        self.reviewer, self.as_reviewer = self.person("reviewer@example.com", Role.REVIEWER, subject)
        self.lead, self.as_lead = self.person("lead@example.com", Role.CURRICULUM_LEAD, subject)

    def person(self, email, role, subject):
        user = User.objects.create_user(email=email, password="Studio-pass-2026", full_name=email.split("@")[0].title())
        RoleGrant.objects.create(user=user, role=role, subject=subject, class_level=None)
        client = Client()
        client.force_login(user, backend="apps.accounts.backends.EmailOrMobileBackend")
        return user, client

    def draft(self):
        res = call(self.as_author, "post", f"/lessons/{self.lesson1.id}/drafts")
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def test_author_reviewer_lead_journey(self):
        home = self.as_author.get("/api/v1/studio/home").json()
        self.assertIn("author", home["roles"])
        self.assertIn(str(self.lesson1.id), [lesson["id"] for lesson in home["lessons"]])

        v = self.draft()
        self.assertEqual(v["status"], "draft")
        self.assertEqual(v["sections"], v["live_sections"])  # a draft starts from the live text
        self.assertEqual(
            call(self.as_author, "post", f"/lessons/{self.lesson1.id}/drafts").status_code, 200
        )  # same one

        new = [{"heading": "What is data?", "text": "Data is facts we record."}, {"heading": "", "text": ""}]
        v = call(self.as_author, "put", f"/versions/{v['id']}", {"sections": new, "ai_used": True}).json()
        self.assertEqual(v["sections"], new[:1])  # empty sections dropped
        self.assertTrue(v["is_ai_draft"])
        v = call(self.as_author, "post", f"/versions/{v['id']}/submit").json()
        self.assertEqual(v["status"], "in_review")
        self.assertEqual(
            call(
                self.as_author, "post", f"/versions/{v['id']}/review", {"decision": "approve", "checklist": CHECKED}
            ).status_code,
            409,
        )  # noqa: E501  never your own

        queue = self.as_reviewer.get("/api/v1/studio/home").json()["to_review"]
        self.assertEqual([q["id"] for q in queue], [v["id"]])
        self.assertEqual(
            call(self.as_reviewer, "post", f"/versions/{v['id']}/review", {"decision": "request_changes"}).status_code,
            400,
        )  # noqa: E501
        v = call(
            self.as_reviewer,
            "post",
            f"/versions/{v['id']}/review",
            {"decision": "request_changes", "comment": "Add an example."},
        ).json()  # noqa: E501
        self.assertEqual((v["status"], v["comments"][0]["text"]), ("changes_requested", "Add an example."))

        call(
            self.as_author,
            "put",
            f"/versions/{v['id']}",
            {"sections": [{"heading": "What is data?", "text": "Data is facts. Example: scores."}]},
        )  # noqa: E501
        call(self.as_author, "post", f"/versions/{v['id']}/submit")
        partial = call(
            self.as_reviewer,
            "post",
            f"/versions/{v['id']}/review",
            {"decision": "approve", "checklist": [True, True, True, False]},
        )  # noqa: E501
        self.assertEqual(partial.status_code, 400)
        v = call(
            self.as_reviewer, "post", f"/versions/{v['id']}/review", {"decision": "approve", "checklist": CHECKED}
        ).json()  # noqa: E501
        self.assertEqual(v["status"], "approved")

        self.assertEqual(call(self.as_reviewer, "post", f"/versions/{v['id']}/publish").status_code, 403)  # leads only
        self.assertEqual([q["id"] for q in self.as_lead.get("/api/v1/studio/home").json()["to_publish"]], [v["id"]])
        v = call(self.as_lead, "post", f"/versions/{v['id']}/publish").json()
        self.assertEqual(v["status"], "published")
        live = ContentVersion.objects.get(lesson=self.lesson1, status="published")
        self.assertEqual(live.body["sections"][0]["blocks"][0]["text"], "Data is facts. Example: scores.")
        self.assertEqual(ContentVersion.objects.filter(lesson=self.lesson1, status="archived").count(), 1)
        self.assertTrue(AuditLog.objects.filter(action="content.published").exists())

    def test_roles_are_scoped_by_subject(self):
        maths = Subject.objects.get(slug="mathematics")
        _, outsider = self.person("maths@example.com", Role.AUTHOR, maths)
        self.assertEqual(call(outsider, "post", f"/lessons/{self.lesson1.id}/drafts").status_code, 404)
        v = self.draft()
        self.assertEqual(outsider.get(f"/api/v1/studio/versions/{v['id']}").status_code, 404)
        _, student = self.make_student()
        self.assertEqual(student.get("/api/v1/studio/home").status_code, 403)
        self.assertEqual(Client().get("/api/v1/studio/home").status_code, 401)

    def test_only_the_author_edits_and_only_while_a_draft(self):
        v = self.draft()
        self.assertEqual(
            call(
                self.as_reviewer, "put", f"/versions/{v['id']}", {"sections": [{"heading": "x", "text": "y"}]}
            ).status_code,
            409,
        )  # noqa: E501
        call(self.as_author, "post", f"/versions/{v['id']}/submit")
        self.assertEqual(
            call(
                self.as_author, "put", f"/versions/{v['id']}", {"sections": [{"heading": "x", "text": "y"}]}
            ).status_code,
            409,
        )  # noqa: E501

    def test_ai_assist_drafts_a_section_and_is_audited(self):
        v = self.draft()
        self.assertEqual(
            call(self.as_author, "post", f"/versions/{v['id']}/assist", {"heading": "Labels"}).json()["error"]["code"],
            "feature_unavailable",
        )  # noqa: E501

        class FakeClient:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def draft_section(self, payload):
                self.payload = payload
                return {"text": f"Draft about {payload['heading']}", "provider": "mock"}

        with (
            patch("apps.studio.services.ai.is_configured", return_value=True),
            patch("apps.studio.services.ai.get_client", return_value=FakeClient()),
        ):
            res = call(
                self.as_author, "post", f"/versions/{v['id']}/assist", {"heading": "Labels", "notes": "the answer"}
            )
        self.assertEqual(res.json(), {"text": "Draft about Labels", "provider": "mock"})
        self.assertTrue(AuditLog.objects.filter(action="content.ai_draft").exists())
        self.assertEqual(
            call(self.as_reviewer, "post", f"/versions/{v['id']}/assist", {"heading": "x"}).status_code, 409
        )
