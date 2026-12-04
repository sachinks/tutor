"""The web app's home-screen reads: my courses, the course page for a student, and a parent's view of a child."""

from io import StringIO

from django.core.management import call_command
from django.test import Client, TestCase, override_settings

from apps.accounts.models import User
from apps.catalogue.models import Lesson
from apps.commerce.models import Entitlement
from apps.core.testing import QueryBudgetMixin
from apps.demo.people import BY_KEY

from .test_queries import WRONG
from .tests import LoopBase, post

PASSWORD = "Overview-Pass-2026-x"


def finish(client, slug):
    lesson = Lesson.objects.get(slug=slug)
    client.get(f"/api/v1/lessons/{lesson.id}")
    return post(client, f"/lessons/{lesson.id}/finish")


class MyCoursesTests(QueryBudgetMixin, LoopBase):
    def test_enrolled_course_with_progress_and_next_lesson(self):
        student, client = self.make_student()
        Entitlement.objects.create(student=student, product_type="course", product_id=self.course.id)
        before = client.get("/api/v1/student/courses").json()["courses"]
        self.assertEqual([c["slug"] for c in before], ["ai-foundations"])
        course = before[0]
        self.assertTrue(course["enrolled"])
        self.assertEqual(course["lessons_finished"], 0)
        self.assertEqual(course["percent"], 0)
        self.assertGreater(course["lessons_total"], 0)
        self.assertEqual(course["next_lesson"]["title"], self.lesson1.title)

        self.assertEqual(finish(client, "what-is-data").status_code, 200)
        after = client.get("/api/v1/student/courses").json()["courses"][0]
        self.assertEqual(after["lessons_finished"], 1)
        self.assertEqual(after["percent"], round(100 / after["lessons_total"]))
        self.assertNotEqual(after["next_lesson"]["id"], str(self.lesson1.id))

    def test_lessons_without_published_content_are_not_counted(self):
        student, client = self.make_student()
        Entitlement.objects.create(student=student, product_type="course", product_id=self.course.id)
        course = client.get("/api/v1/student/courses").json()["courses"][0]
        published = Lesson.objects.filter(module__course=self.course, versions__status="published").distinct().count()
        self.assertEqual(course["lessons_total"], published)  # the empty "Paid lesson" isn't counted
        self.assertNotIn(self.paid_lesson.title, str(course))

    def test_a_course_started_through_free_lessons_shows_as_not_enrolled(self):
        _, client = self.make_student()
        self.assertEqual(client.get("/api/v1/student/courses").json()["courses"], [])
        client.get(f"/api/v1/lessons/{self.lesson1.id}")  # free lesson: opening it starts the course
        courses = client.get("/api/v1/student/courses").json()["courses"]
        self.assertEqual([(c["slug"], c["enrolled"]) for c in courses], [("ai-foundations", False)])

    def test_only_students_with_consent(self):
        _, waiting = self.make_student(status="awaiting_consent", email="wait@example.com")
        self.assertEqual(waiting.get("/api/v1/student/courses").json()["error"]["code"], "consent_required")
        self.assertEqual(Client().get("/api/v1/student/courses").status_code, 401)

    def test_query_count_does_not_grow_with_progress(self):
        student, client = self.make_student()
        Entitlement.objects.create(student=student, product_type="course", product_id=self.course.id)
        finish(client, "what-is-data")
        self.assertQueriesDoNotGrow(
            lambda: client.get("/api/v1/student/courses"),
            lambda: finish(client, "learning-from-examples"),
            budget=12,
        )


class CoursePageForStudentTests(LoopBase):
    def lessons(self, client):
        body = client.get(f"/api/v1/courses/{self.course.slug}").json()
        return body, {lesson["title"]: lesson for m in body["modules"] for lesson in m["lessons"]}

    def test_anonymous_visitors_see_the_plain_public_page(self):
        body, lessons = self.lessons(Client())
        self.assertIsNone(body["enrolled"])
        self.assertTrue(all(lesson["access"] is None and lesson["finished"] is None for lesson in lessons.values()))

    def test_student_without_enrolment_sees_free_and_locked(self):
        _, client = self.make_student()
        body, lessons = self.lessons(client)
        self.assertIs(body["enrolled"], False)
        self.assertEqual(lessons[self.lesson1.title]["access"], "free")
        self.assertEqual(lessons[self.paid_lesson.title]["access"], "locked")

    def test_enrolled_student_sees_open_lessons_and_what_they_finished(self):
        student, client = self.make_student()
        Entitlement.objects.create(student=student, product_type="course", product_id=self.course.id)
        finish(client, "what-is-data")
        body, lessons = self.lessons(client)
        self.assertIs(body["enrolled"], True)
        self.assertEqual(lessons[self.paid_lesson.title]["access"], "open")
        self.assertIs(lessons[self.lesson1.title]["finished"], True)
        self.assertIs(lessons[self.paid_lesson.title]["finished"], False)

    def test_student_waiting_for_consent_sees_the_public_page(self):
        _, client = self.make_student(status="awaiting_consent")
        body, _ = self.lessons(client)
        self.assertIsNone(body["enrolled"])


@override_settings(TUTOR_DEMO_DATA=True, TUTOR_DEMO_PASSWORD=PASSWORD)
class ParentChildProgressTests(QueryBudgetMixin, TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", stdout=StringIO())
        cls.kabir = User.objects.get(mobile=BY_KEY["kabir"].mobile)  # child of the demo "parent", rich history

    def client_for(self, key):
        client = Client()
        client.force_login(
            User.objects.get(mobile=BY_KEY[key].mobile), backend="apps.accounts.backends.EmailOrMobileBackend"
        )
        return client

    def url(self, child=None):
        return f"/api/v1/parent/children/{(child or self.kabir).pk}/progress"

    def test_parent_sees_their_childs_progress(self):
        response = self.client_for("parent").get(self.url())
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["child"]["full_name"], self.kabir.full_name)
        self.assertTrue(body["courses"])
        self.assertEqual(set(body["mastery"]), {"not_started", "weak", "developing", "mastered"})
        self.assertGreater(sum(body["mastery"].values()), 0)
        self.assertTrue(body["recent_quizzes"])
        self.assertLessEqual(len(body["recent_quizzes"]), 5)
        self.assertGreater(body["lessons_finished"], 0)

    def test_never_includes_tutor_chat_text(self):
        body = self.client_for("parent").get(self.url()).json()
        self.assertEqual(
            set(body),
            {"child", "courses", "mastery", "recent_quizzes", "lessons_finished", "streak_days", "deletes_on"},
        )

    def test_anyone_else_gets_404(self):
        for key in ("farhan", "kabir", "ananya", "teacher"):  # another parent, the child, an admin, a teacher
            with self.subTest(who=key):
                self.assertEqual(self.client_for(key).get(self.url()).status_code, 404)
        self.assertEqual(Client().get(self.url()).status_code, 401)

    def test_a_paused_child_is_still_visible_to_their_parent(self):
        rohan = User.objects.get(mobile=BY_KEY["rohan"].mobile)  # consent withdrawn in the demo world
        body = self.client_for("farhan").get(self.url(rohan)).json()
        self.assertEqual(body["child"]["status"], "paused")

    def test_query_count_does_not_grow_with_history(self):
        parent = self.client_for("parent")
        kabir = self.client_for("kabir")

        def more_history():
            lesson = Lesson.objects.get(slug="what-is-data")
            aid = post(kabir, f"/lessons/{lesson.id}/quiz/start").json()["attempt_id"]
            for position, choice in enumerate(WRONG["what-is-data"], start=1):
                post(kabir, f"/attempts/{aid}/answers", {"position": position, "choice_index": choice})
            post(kabir, f"/attempts/{aid}/submit")

        self.assertQueriesDoNotGrow(
            lambda: parent.get(self.url()), more_history, budget=17
        )  # +1: this demo child is in a live batch (D67)


class FreeLessonPlanTests(LoopBase):
    """A course started through its free module (D52): Today and the course card suggest free lessons, never locked."""

    def setUp(self):
        from apps.content.models import ContentVersion

        # The seed's paid module has no content; publish its lesson so there is a locked lesson to wrongly point at.
        author = User.objects.create_user(email="author@example.com", password="Author-pass-2026", full_name="Author")
        ContentVersion.objects.create(
            lesson=self.paid_lesson,
            version_no=1,
            status=ContentVersion.Status.PUBLISHED,
            body={"sections": []},
            author=author,
        )
        self.course = self.course
        lessons = Lesson.objects.filter(module__course=self.course, versions__status="published").distinct()
        self.free = list(lessons.filter(module_id=self.course.free_module_id).order_by("module__position", "position"))
        self.locked = lessons.exclude(module_id=self.course.free_module_id)
        self.assertGreaterEqual(len(self.free), 2)
        self.assertEqual(list(self.locked), [self.paid_lesson])

    def card(self, client):
        return next(c for c in client.get("/api/v1/student/courses").json()["courses"] if c["slug"] == self.course.slug)

    def test_today_suggests_the_next_free_lesson_of_a_started_course(self):
        _, client = self.make_student()
        self.assertIsNone(client.get("/api/v1/student/today").json()["next_lesson"])  # nothing started yet
        client.get(f"/api/v1/lessons/{self.free[0].id}")  # opening a free lesson starts the course
        today = client.get("/api/v1/student/today").json()["next_lesson"]
        self.assertEqual(today["id"], str(self.free[0].id))
        self.assertEqual(self.card(client)["next_lesson"]["id"], str(self.free[0].id))

        finish(client, self.free[0].slug)
        self.assertEqual(client.get("/api/v1/student/today").json()["next_lesson"]["id"], str(self.free[1].id))

    def test_after_the_free_lessons_nothing_points_at_a_locked_lesson(self):
        _, client = self.make_student()
        for lesson in self.free:
            self.assertEqual(finish(client, lesson.slug).status_code, 200)
        self.assertIsNone(client.get("/api/v1/student/today").json()["next_lesson"])
        card = self.card(client)
        self.assertIsNone(card["next_lesson"])
        self.assertFalse(card["completed"])
        self.assertEqual(card["lessons_finished"], len(self.free))

    def test_an_enrolled_student_continues_into_the_paid_lessons(self):
        student, client = self.make_student()
        Entitlement.objects.create(student=student, product_type="course", product_id=self.course.id)
        for lesson in self.free:
            finish(client, lesson.slug)
        nxt = client.get("/api/v1/student/today").json()["next_lesson"]
        self.assertIn(nxt["id"], {str(i) for i in self.locked.values_list("id", flat=True)})
