"""Money on screens people read (M4): stored and sent as whole paise, shown and typed as rupees.

`rupees(49900)` → "₹499.00" (Indian digit grouping: ₹1,49,900.00). In the Django admin, `rupee_column` makes a
"Price (₹)" list column and `PaiseAsRupeesForm` swaps a `*_paise` field for a rupees box (499 or 499.50) that saves
paise, so operations staff never type or read paise.
"""

from decimal import ROUND_HALF_UP, Decimal

from django import forms
from django.contrib import admin


def _indian_grouping(whole: int) -> str:
    s = str(whole)
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join(groups) + "," + tail


def rupees(paise) -> str:
    if paise is None:
        return "—"
    paise = int(paise)
    sign = "−" if paise < 0 else ""
    whole, part = divmod(abs(paise), 100)
    return f"{sign}₹{_indian_grouping(whole)}.{part:02d}"


def to_paise(amount: Decimal) -> int:
    return int((Decimal(amount) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def rupee_column(field: str, label: str = "Price (₹)"):
    """A sortable admin list column showing a paise field as rupees."""

    @admin.display(description=label, ordering=field)
    def column(*args):  # used as a ModelAdmin attribute, so it is called as a method: (admin, obj)
        return rupees(getattr(args[-1], field))

    column.__name__ = f"{field}_in_rupees"
    return column


class PaiseAsRupeesForm(forms.ModelForm):
    """Admin form: `price_paise` is edited as rupees. The admin must also `exclude = ("price_paise",)`."""

    paise_field = "price_paise"
    rupees = forms.DecimalField(
        label="Price (₹)",
        min_value=0,
        max_digits=10,
        decimal_places=2,
        help_text="In rupees, e.g. 499 or 499.50. Stored as paise.",
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        current = getattr(self.instance, self.paise_field, None) if self.instance.pk else None
        self.fields["rupees"].initial = (Decimal(current) / 100) if current is not None else Decimal("0")

    def save(self, commit=True):
        setattr(self.instance, self.paise_field, to_paise(self.cleaned_data["rupees"]))
        return super().save(commit=commit)
