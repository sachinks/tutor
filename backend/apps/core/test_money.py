"""Money shown and typed as rupees, stored as paise (M4)."""

from decimal import Decimal

from django.contrib.admin.sites import site
from django.core.management import call_command
from django.test import Client, TestCase

from apps.accounts.models import User
from apps.catalogue.models import Course

from .money import rupees, to_paise


class RupeesTests(TestCase):
    def test_formatting(self):
        self.assertEqual(rupees(49900), "₹499.00")
        self.assertEqual(rupees(149950), "₹1,499.50")
        self.assertEqual(rupees(1234567800), "₹1,23,45,678.00")  # Indian grouping
        self.assertEqual(rupees(0), "₹0.00")
        self.assertEqual(rupees(None), "—")

    def test_to_paise_rounds_to_the_nearest_paisa(self):
        self.assertEqual(to_paise(Decimal("499")), 49900)
        self.assertEqual(to_paise(Decimal("499.505")), 49951)


class AdminRupeesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_catalogue", verbosity=0)

    def setUp(self):
        admin = User.objects.create_superuser(email="root@example.com", password="Root-pass-2026", full_name="Root")
        self.client = Client()
        self.client.force_login(admin, backend="apps.accounts.backends.EmailOrMobileBackend")
        self.course = Course.objects.get(slug="ai-foundations")

    def test_lists_show_rupees_not_paise(self):
        body = self.client.get("/admin/catalogue/course/").content.decode()
        self.assertIn("Price (₹)", body)
        self.assertIn("₹499.00", body)
        self.assertNotIn(">49900<", body)

    def test_the_form_takes_rupees_and_saves_paise(self):
        url = f"/admin/catalogue/course/{self.course.pk}/change/"
        page = self.client.get(url).content.decode()
        self.assertIn('name="rupees"', page)
        self.assertNotIn('name="price_paise"', page)
        form = self.client.get(url).context["adminform"].form
        data = {k: v for k, v in form.initial.items() if v is not None and not isinstance(v, (list, dict))}
        data.update(
            {
                "rupees": "599.50",
                "subject": self.course.subject_id,
                "modules-TOTAL_FORMS": "0",
                "modules-INITIAL_FORMS": "0",
                "modules-MIN_NUM_FORMS": "0",
                "modules-MAX_NUM_FORMS": "1000",
            }
        )
        data.pop("price_paise", None)
        res = self.client.post(url, data)
        self.assertIn(res.status_code, (200, 302))
        self.course.refresh_from_db()
        if res.status_code == 200:  # show the form errors if the save was refused
            self.fail(res.context["adminform"].form.errors.as_text())
        self.assertEqual(self.course.price_paise, 59950)

    def test_every_money_admin_is_in_rupees(self):
        for model, column in (
            ("catalogue.course", "price"),
            ("catalogue.programme", "price"),
            ("batches.batch", "price"),
            ("commerce.order", "amount"),
            ("commerce.enrolmentrequest", "price"),
        ):
            ma = next(a for m, a in site._registry.items() if m._meta.label_lower == model)
            self.assertIn(column, ma.list_display, model)
            self.assertFalse(any("paise" in str(c) for c in ma.list_display), model)
