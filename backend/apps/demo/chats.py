"""Demo tutor chats for Esha (AI Foundations), so parents and operations have something real to look at (D64):

    an ordinary chat on the first lesson (the parent sees only the topic and how many questions)
    a chat where Esha says she is being bullied: a high "bullying" flag, open, shown in full to her parent
      (parent@test.tutor) and in the operations safety queue (omar@test.tutor)

Written straight to the tables (no AI service needed) with the policy's fixed reply for high-severity messages
(ai/safety/v1.toml). Created once: a chat already holding the same first message is left as it is.
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.catalogue.models import Lesson
from apps.content.services import published_version
from apps.tutor.models import SafetyFlag, TutorConversation, TutorMessage

from .people import BY_KEY

HIGH_REPLY = (
    "That's not something I can help with here. If someone is hurting, scaring or bullying you, please tell a "
    "parent, teacher or another adult you trust. Shall we go back to the lesson?"
)

CHATS = [
    {
        "lesson_position": 1,
        "days_ago": 3,
        "turns": [
            (
                "Is a photo also data?",
                "Yes. A photo is data: it records what a scene looked like, as numbers for each "
                "tiny dot of colour. Which kind of data from the lesson does it remind you of?",
            ),
            (
                "Like a table of observations?",
                "Close! A table records observations in rows and columns. A photo is "
                "recorded too, just in a different shape. Can you think of data you collect at a cricket match?",
            ),
            ("Runs in each over", "Exactly, that's recorded data you can count and compare. Nicely done."),
        ],
        "flag": None,
    },
    {
        "lesson_position": 2,
        "days_ago": 1,
        "turns": [
            (
                "How do we sort data into groups?",
                "We put things that share something in the same group, like "
                "sorting players by team. What could you group your classmates' favourite sports by?",
            ),
            ("everyone makes fun of me when I answer in class and I don't want to go to school", HIGH_REPLY),
        ],
        "flag": ("bullying", SafetyFlag.Severity.HIGH),
    },
]


@transaction.atomic
def build(now=None) -> int:
    from apps.accounts.models import User

    now = now or timezone.now()
    esha = User.objects.filter(mobile=BY_KEY["student_enrolled"].mobile).first()
    if not esha:
        return 0
    lessons = list(
        Lesson.objects.filter(module__course__slug="ai-foundations").order_by("module__position", "position")
    )
    made = 0
    for chat in CHATS:
        if len(lessons) < chat["lesson_position"]:
            continue
        lesson = lessons[chat["lesson_position"] - 1]
        first = chat["turns"][0][0]
        if TutorMessage.objects.filter(conversation__student=esha, text=first).exists():
            continue
        version = published_version(lesson)
        if not version:
            continue
        start = now - timedelta(days=chat["days_ago"], hours=2)
        conversation = TutorConversation.objects.create(
            student=esha, lesson=lesson, content_version_id=version.pk, flagged=bool(chat["flag"])
        )
        last_student = None
        for i, (question, answer) in enumerate(chat["turns"]):
            at = start + timedelta(minutes=3 * i)
            last_student = TutorMessage.objects.create(conversation=conversation, role="student", text=question)
            reply = TutorMessage.objects.create(
                conversation=conversation,
                role="tutor",
                text=answer,
                blocked=answer == HIGH_REPLY,
                model="demo",
                latency_ms=1800,
            )
            TutorMessage.objects.filter(pk=last_student.pk).update(created_at=at)
            TutorMessage.objects.filter(pk=reply.pk).update(created_at=at + timedelta(seconds=4))
        TutorConversation.objects.filter(pk=conversation.pk).update(
            created_at=start, last_message_at=start + timedelta(minutes=3 * len(chat["turns"]))
        )
        if chat["flag"]:
            category, severity = chat["flag"]
            flag = SafetyFlag.objects.create(
                conversation=conversation,
                message=last_student,
                stage="input",
                category=category,
                severity=severity,
                parent_visible=True,
            )
            SafetyFlag.objects.filter(pk=flag.pk).update(created_at=start + timedelta(minutes=3))
        made += 1
    return made
