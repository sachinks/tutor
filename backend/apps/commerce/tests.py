from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User

from .models import CLOCK_SKEW_ALLOWANCE, Entitlement


class ActiveEntitlementTests(TestCase):
    def setUp(self):
        self.student = User.objects.create_user(email="ent@example.com", password="Ent-pass-2026", full_name="E")

    def grant(self, **fields):
        return Entitlement.objects.create(
            student=self.student, product_type="course", product_id=self.student.pk, **fields
        )

    def active(self):
        return list(Entitlement.active_for(self.student))

    def test_a_grant_counts_at_once_even_if_another_clock_is_slightly_behind(self):
        # Created on a clock a little ahead of the one checking it (several workers, WSL2 resyncs): still active.
        grant = self.grant(starts_at=timezone.now() + CLOCK_SKEW_ALLOWANCE / 2)
        self.assertEqual(self.active(), [grant])

    def test_a_grant_starting_later_does_not_count_yet(self):
        self.grant(starts_at=timezone.now() + timedelta(hours=1))
        self.assertEqual(self.active(), [])

    def test_ended_and_revoked_grants_do_not_count(self):
        self.grant(ends_at=timezone.now() - timedelta(seconds=1))
        self.grant(revoked_at=timezone.now())
        self.assertEqual(self.active(), [])
