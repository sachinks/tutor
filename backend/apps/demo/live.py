"""Live batches for the demo (D67), so families, the teacher and operations see a running class:

    maths-8-live          online, Tue and Thu 5 pm IST, started 3 weeks ago, Esha and Kabir enrolled, past sessions
                          held with attendance, a meeting link for enrolled students (a placeholder address)
    science-8-salt-lake   at the Salt Lake centre in Kolkata, Saturdays 10 am, starts next week, seats open

Teacher: Ravi Kumar (ravi@test.tutor). Created once: an existing batch keeps its sessions and attendance, so dates
are relative to the first seed.
"""

from datetime import datetime, time, timedelta

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import TeacherProfile, User
from apps.batches.models import Attendance, Batch, Centre, Session
from apps.batches.services import end_of
from apps.catalogue.models import Course, Lesson
from apps.commerce.models import Entitlement

from .people import BY_KEY

MEET = "https://meet.example.com/tutor-maths-8"  # placeholder: the demo never sends anyone to a real meeting
# Esha misses one class; Kabir is late twice. One letter per past session: P present, L late, A absent.
PATTERNS = {"student_enrolled": "PPAPPP", "kabir": "PLPPLP"}


def _user(key):
    return User.objects.filter(mobile=BY_KEY[key].mobile).first()


def _at(day, hour, minute=0):
    return timezone.make_aware(datetime.combine(day, time(hour, minute)))


def _days(start, end, weekdays):
    day = start
    while day <= end:
        if day.weekday() in weekdays:
            yield day
        day += timedelta(days=1)


@transaction.atomic
def build(today=None) -> int:
    teacher = _user("ravi")
    maths = Course.objects.filter(slug="mathematics-class-8").first()
    science = Course.objects.filter(slug="science-class-8").first()
    if not (teacher and maths and science):
        return 0
    TeacherProfile.objects.update_or_create(
        user=teacher,
        defaults={
            "display_name": "Ravi Kumar",
            "short_bio": "Maths and science teacher in Kolkata for 12 years. Loves turning word problems into stories.",
        },
    )
    today = today or timezone.localdate()
    made = 0

    live, created = Batch.objects.get_or_create(
        slug="maths-8-live",
        defaults={
            "title": "Maths Class 8 · Live online",
            "course": maths,
            "teacher": teacher,
            "seats": 25,
            "price_paise": 149900,
            "schedule": "Tue and Thu, 5–6 pm",
            "starts_on": today - timedelta(days=21),
            "ends_on": today + timedelta(days=63),
            "status": "published",
        },
    )
    if created:
        made += 1
        lessons = list(Lesson.objects.filter(module__course=maths).order_by("module__position", "position"))
        now = timezone.now()
        sessions = []
        for i, day in enumerate(_days(live.starts_on, live.ends_on, {1, 3})):  # Tue, Thu
            starts = _at(day, 17)
            sessions.append(
                Session.objects.create(
                    batch=live,
                    starts_at=starts,
                    meeting_url=MEET,
                    lesson=lessons[i % len(lessons)] if lessons else None,
                    status=Session.Status.DONE if starts + timedelta(hours=1) < now else Session.Status.SCHEDULED,
                )
            )
        past = [s for s in sessions if s.status == Session.Status.DONE]
        for key, pattern in PATTERNS.items():
            student = _user(key)
            if not student:
                continue
            for session, letter in zip(past[-len(pattern) :], pattern, strict=False):
                Attendance.objects.get_or_create(
                    session=session,
                    student=student,
                    defaults={"status": {"P": "present", "L": "late", "A": "absent"}[letter], "marked_by": teacher},
                )
    # Every run: the demo students keep their seats (also after an older seed revoked them).
    for key in PATTERNS:
        student = _user(key)
        if (
            student
            and not Entitlement.objects.filter(
                student=student, product_type="batch", product_id=live.pk, revoked_at__isnull=True
            ).exists()
        ):
            Entitlement.objects.create(
                student=student,
                product_type="batch",
                product_id=live.pk,
                source="admin_grant",
                starts_at=_at(live.starts_on, 9),
                ends_at=end_of(live),
            )

    centre, _ = Centre.objects.get_or_create(
        name="TUTOR Salt Lake Centre",
        defaults={"city": "Kolkata", "address": "Sector V, Salt Lake, Kolkata 700091"},
    )
    nearby, created = Batch.objects.get_or_create(
        slug="science-8-salt-lake",
        defaults={
            "title": "Science Class 8 · Salt Lake centre",
            "course": science,
            "mode": Batch.Mode.CENTRE,
            "centre": centre,
            "teacher": teacher,
            "seats": 12,
            "price_paise": 249900,
            "schedule": "Saturdays, 10–11:30 am",
            "starts_on": today + timedelta(days=5),
            "ends_on": today + timedelta(days=89),
            "status": "published",
        },
    )
    if created:
        made += 1
        lessons = list(Lesson.objects.filter(module__course=science).order_by("module__position", "position"))
        for i, day in enumerate(_days(nearby.starts_on, nearby.ends_on, {5})):  # Saturday
            Session.objects.create(
                batch=nearby,
                starts_at=_at(day, 10),
                duration_minutes=90,
                room="Room 2",
                lesson=lessons[i % len(lessons)] if lessons else None,
            )
    return made
