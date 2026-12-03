"""Schema class names must be unique across the API.

OpenAPI names each schema after its class, so two classes called `ItemOut` (the catalogue's and the quiz's) became one
entry in openapi.json and the generated web types described catalogue results as quiz questions (found 2026-12-03).
"""

from django.test import SimpleTestCase
from ninja import Schema


def _schema_classes():
    from config.api import api  # noqa: F401 (imports every router, so every schema class exists)

    found, stack = [], list(Schema.__subclasses__())
    while stack:
        cls = stack.pop()
        stack.extend(cls.__subclasses__())
        if cls.__module__.startswith("apps."):
            found.append(cls)
    return found


class SchemaNameTests(SimpleTestCase):
    def test_every_schema_class_has_its_own_name(self):
        by_name: dict[str, set[str]] = {}
        for cls in _schema_classes():
            by_name.setdefault(cls.__name__, set()).add(f"{cls.__module__}.{cls.__qualname__}")
        clashes = {name: sorted(paths) for name, paths in by_name.items() if len(paths) > 1}
        self.assertEqual(clashes, {}, "rename one of each pair: OpenAPI would merge them into one schema")
