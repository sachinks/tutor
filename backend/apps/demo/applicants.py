"""Teacher applicants for the demo (D68), waiting in the operations queue (omar@ or ananya@ → /console/applications):

    sunita@test.tutor   Science, Classes 7–8, wants to write lessons and teach a centre batch in Kolkata
    arjun@test.tutor    Mathematics, Classes 9–10, wants to write lessons, online from Pune

Kept out of the demo people list on purpose: the people sync resets roles, and approving an applicant in a demo should
stick. Created once; an applicant already decided stays decided.
"""

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import TeacherProfile, User
from apps.applications.models import TeacherApplication

APPLICANTS = [
    {
        "full_name": "Sunita Das",
        "email": "sunita@test.tutor",
        "mobile": "+919000000051",
        "subjects": ["science"],
        "class_numbers": [7, 8],
        "boards": ["CBSE", "ICSE"],
        "roles": ["author", "batch_teacher"],
        "mode": "centre",
        "city": "Kolkata",
        "qualifications": "M.Sc. Physics, B.Ed. CTET qualified.",
        "experience": "9 years teaching Science to Classes 6–8 at a CBSE school in Salt Lake; runs the science club.",
        "sample": (
            "Why does a ball stop rolling? Something is pushing back on it: **friction**. Rub your palms together. "
            "Feel the warmth? That is friction turning movement into heat. A smooth floor has less friction than a "
            "rough road, so the ball rolls further on the floor."
        ),
    },
    {
        "full_name": "Arjun Mehta",
        "email": "arjun@test.tutor",
        "mobile": "+919000000052",
        "subjects": ["mathematics"],
        "class_numbers": [9, 10],
        "boards": ["CBSE"],
        "roles": ["author"],
        "mode": "online",
        "city": "Pune",
        "qualifications": "B.Tech, M.Sc. Mathematics.",
        "experience": "4 years as an online maths tutor for Classes 9–10; writes practice sheets for a coaching class.",
        "sample": (
            "A **linear equation** is a balance. If 3x + 5 = 20, take 5 from both sides to keep it level: 3x = 15. "
            "Now share 15 equally into 3 groups: x = 5. Check it: 3 × 5 + 5 = 20."
        ),
    },
]


@transaction.atomic
def build(password: str) -> int:
    made = 0
    now = timezone.now()
    for a in APPLICANTS:
        user = User.objects.filter(email=a["email"]).first()
        if user is None:
            user = User.objects.create_user(
                email=a["email"],
                mobile=a["mobile"],
                password=password,
                full_name=a["full_name"],
                account_type="teacher",
            )
            user.email_verified_at = user.mobile_verified_at = now
            user.save(update_fields=["email_verified_at", "mobile_verified_at"])
            made += 1
        elif not user.check_password(password):
            user.set_password(password)
            user.save(update_fields=["password"])
        TeacherProfile.objects.get_or_create(
            user=user,
            defaults={
                "display_name": a["full_name"],
                "qualifications": a["qualifications"],
                "experience": a["experience"],
            },
        )
        fields = {
            k: a[k]
            for k in (
                "subjects",
                "class_numbers",
                "boards",
                "roles",
                "mode",
                "city",
                "qualifications",
                "experience",
                "sample",
            )
        }
        TeacherApplication.objects.get_or_create(user=user, defaults=fields)
    return made
