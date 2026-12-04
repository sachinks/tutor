"""Delete the data of children whose consent was withdrawn 30 days ago (and not restored), or who were never approved
by a parent within 30 days (M5, D69). Run daily.

    python manage.py purge_children            # delete
    python manage.py purge_children --dry-run  # only count
"""

from django.core.management.base import BaseCommand

from apps.accounts.privacy import purge_due


class Command(BaseCommand):
    help = "Delete children's data 30 days after consent was withdrawn or never given (D69)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        n = purge_due(dry_run=options["dry_run"])
        verb = "would delete" if options["dry_run"] else "deleted"
        self.stdout.write(f"purge_children: {verb} {n} child account(s).")
