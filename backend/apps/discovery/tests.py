"""The exploratory test (S3, D60)."""

import json

from django.test import Client

from apps.learning.tests import LoopBase

from . import exploratory
from .models import ExploratoryResult


def answers_for(area):
    """Pick the option pointing at `area` in every question."""
    picked = {}
    for qi, (_, options) in enumerate(exploratory.QUESTIONS):
        oi = next(i for i, (_, a) in enumerate(options) if a == area)
        picked[f"q{qi + 1}"] = f"q{qi + 1}o{oi + 1}"
    return picked


def post(client, path, data):
    return client.post(f"/api/v1{path}", data=json.dumps(data), content_type="application/json")


class ExploratoryTests(LoopBase):
    def test_every_question_offers_each_area_once(self):
        for text, options in exploratory.QUESTIONS:
            with self.subTest(question=text):
                self.assertEqual(sorted(a for _, a in options), sorted(exploratory.AREAS))
        self.assertEqual(len(exploratory.QUESTIONS), 12)

    def test_questions_never_reveal_the_areas(self):
        body = Client().get("/api/v1/exploratory").json()
        self.assertEqual(len(body["questions"]), 12)
        text = json.dumps(body)
        for area in exploratory.AREAS:
            self.assertNotIn(f'"{area}"', text)

    def test_anyone_gets_a_result_and_nothing_is_stored(self):
        res = post(Client(), "/exploratory/score", {"answers": answers_for("ai"), "class_number": 8})
        self.assertEqual(res.status_code, 200, res.content)
        body = res.json()
        self.assertEqual(body["top_area"], "ai")
        self.assertEqual(body["areas"][0], {**body["areas"][0], "key": "ai", "percent": 100})
        self.assertEqual(sum(a["percent"] for a in body["areas"]), 100)
        self.assertEqual([s["slug"] for s in body["suggestions"]], ["ai-foundations"])
        self.assertFalse(ExploratoryResult.objects.exists())

    def test_percentages_always_add_up_to_100(self):
        mixed = answers_for("science")
        mixed.update({k: v for k, v in list(answers_for("commerce").items())[:5]})
        mixed.update({k: v for k, v in list(answers_for("humanities").items())[5:9]})
        percent = exploratory.score(mixed)
        self.assertEqual(sum(percent.values()), 100)
        self.assertEqual(percent, {"science": 25, "commerce": 42, "humanities": 33, "ai": 0})

    def test_incomplete_or_made_up_answers_are_refused(self):
        partial = dict(list(answers_for("ai").items())[:11])
        wrong = {**answers_for("ai"), "q1": "q2o1"}
        for answers in (partial, wrong):
            with self.subTest(n=len(answers)):
                self.assertEqual(post(Client(), "/exploratory/score", {"answers": answers}).status_code, 400)

    def test_a_student_with_consent_saves_by_choice(self):
        _, client = self.make_student()
        self.assertEqual(client.get("/api/v1/student/exploratory").status_code, 204)
        res = post(client, "/exploratory/results", {"answers": answers_for("science")})
        self.assertEqual(res.status_code, 201, res.content)
        latest = client.get("/api/v1/student/exploratory").json()
        self.assertEqual((latest["top_area"], latest["version"]), ("science", exploratory.VERSION))
        self.assertIsNotNone(latest["saved_at"])

    def test_saving_needs_a_student_with_consent(self):
        self.assertEqual(post(Client(), "/exploratory/results", {"answers": answers_for("ai")}).status_code, 401)
        _, waiting = self.make_student(status="awaiting_consent", email="wait@example.com")
        res = post(waiting, "/exploratory/results", {"answers": answers_for("ai")})
        self.assertEqual(res.json()["error"]["code"], "consent_required")
        self.assertFalse(ExploratoryResult.objects.exists())
