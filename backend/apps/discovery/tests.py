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


from apps.assessment.models import QuestionVersion  # noqa: E402
from apps.catalogue.models import SkillPrerequisite  # noqa: E402
from apps.learning.models import MasteryEvent  # noqa: E402

from .models import Warmup  # noqa: E402


class WarmupTests(LoopBase):
    """S6, D61: adaptive warm-up that steps down to prerequisites."""

    def start(self, client):
        return post(client, f"/warmup/{self.course.slug}/start", {})

    def answer(self, client, w, correct):
        version = QuestionVersion.objects.get(pk=Warmup.objects.get(pk=w["id"]).current["version"])
        right = version.body["answer_index"]
        choice = right if correct else (right + 1) % len(version.body["options"])
        return post(client, f"/warmup/attempts/{w['id']}/answer", {"choice_index": choice}).json()

    def test_all_right_means_ready_and_no_step_down(self):
        student, client = self.make_student()
        w = self.start(client).json()
        self.assertEqual(w["status"], "in_progress")
        self.assertNotIn("answer_index", json.dumps(w))  # the answer never reaches the browser
        while w["status"] == "in_progress":
            w = self.answer(client, w, correct=True)
        self.assertEqual(w["result"]["ready_count"], w["result"]["course_skill_count"])
        self.assertEqual(w["result"]["bridge_lessons"], [])
        self.assertTrue(MasteryEvent.objects.filter(student=student, source="warmup").exists())

    def earlier_class_prerequisite(self):
        """An earlier course whose skill the course's first skill rests on (like Class 6 fractions → Class 8)."""
        from apps.accounts.models import User
        from apps.assessment.models import Question
        from apps.catalogue.models import Course, Lesson, LessonSkill, Module, Skill

        first = Skill.objects.get(pk=self.first_skill_id())
        author = User.objects.create_user(email="au@example.com", password="Author-pass-2026", full_name="Au")
        from apps.catalogue.models import ClassLevel

        earlier = Course.objects.create(
            slug="earlier",
            title="Earlier course",
            subject=self.course.subject,
            class_level=ClassLevel.objects.get(number=6),
            status="published",
            price_paise=0,
        )
        module = Module.objects.create(course=earlier, title="Basics", position=1)
        lesson = Lesson.objects.create(module=module, title="The basics", slug="the-basics", position=1)
        basic = Skill.objects.create(code="TEST-BASIC-01", name="The basics", subject=self.course.subject)
        LessonSkill.objects.create(lesson=lesson, skill=basic)
        question = Question.objects.create(lesson=lesson, skill=basic, position=1)
        QuestionVersion.objects.create(
            question=question,
            version_no=1,
            status=QuestionVersion.Status.PUBLISHED,
            author=author,
            body={"stem": "Basic?", "options": ["a", "b"], "answer_index": 0},
        )
        SkillPrerequisite.objects.create(skill=first, requires=basic)
        return basic

    def first_skill_id(self):
        from .warmup import _course_skills

        return _course_skills(self.course)[0]

    def test_a_wrong_answer_asks_about_the_earlier_prerequisite_next(self):
        basic = self.earlier_class_prerequisite()
        _, client = self.make_student()
        w = self.start(client).json()
        self.assertEqual(Warmup.objects.get(pk=w["id"]).current["skill"], self.first_skill_id())
        w = self.answer(client, w, correct=False)
        self.assertEqual(Warmup.objects.get(pk=w["id"]).current["skill"], basic.id)  # stepped down
        w = self.answer(client, w, correct=False)
        while w["status"] == "in_progress":
            w = self.answer(client, w, correct=True)
        result = w["result"]
        self.assertEqual(result["ready_count"], result["course_skill_count"] - 1)
        self.assertEqual(result["bridge_lessons"][0]["title"], "The basics")  # refresh the earlier lesson first
        self.assertIn(
            {"code": "TEST-BASIC-01", "name": "The basics", "ready": False, "in_this_course": False}, result["skills"]
        )
        self.assertLessEqual(w["asked"], w["max_questions"])

    def test_only_the_student_who_started_it_and_with_consent(self):
        _, client = self.make_student()
        w = self.start(client).json()
        _, other = self.make_student(email="other@example.com")
        self.assertEqual(other.get(f"/api/v1/warmup/attempts/{w['id']}").status_code, 404)
        _, waiting = self.make_student(status="awaiting_consent", email="wait@example.com")
        self.assertEqual(self.start(waiting).json()["error"]["code"], "consent_required")
        self.assertEqual(post(Client(), f"/warmup/{self.course.slug}/start", {}).status_code, 401)

    def test_a_finished_warmup_takes_no_more_answers(self):
        _, client = self.make_student()
        w = self.start(client).json()
        while w["status"] == "in_progress":
            w = self.answer(client, w, correct=True)
        res = post(client, f"/warmup/attempts/{w['id']}/answer", {"choice_index": 0})
        self.assertEqual(res.status_code, 409)
