"""The Render start command must still load after a dependency update.

render.yaml starts the platform with gunicorn and uvicorn's worker class. Nothing else imports that class, so a
uvicorn or gunicorn release that moved or removed it would pass every other test and only fail on Render.
"""

import re
from pathlib import Path

from django.test import SimpleTestCase
from django.utils.module_loading import import_string
from gunicorn.workers.base import Worker

RENDER_YAML = Path(__file__).resolve().parents[3] / "render.yaml"


def _platform_start_command() -> str:
    match = re.search(r"name: tutor-platform\n(?:.*\n)*?\s+startCommand: (.+)", RENDER_YAML.read_text())
    if not match:
        raise LookupError("tutor-platform startCommand not found in render.yaml")
    return match.group(1)


class RenderStartCommandTests(SimpleTestCase):
    def test_worker_class_loads(self):
        worker_path = re.search(r"-k\s+(\S+)", _platform_start_command()).group(1)
        worker = import_string(worker_path)
        self.assertTrue(issubclass(worker, Worker), f"{worker_path} is not a gunicorn worker")

    def test_asgi_application_loads(self):
        module, attr = re.search(r"gunicorn\s+(\S+):(\S+)", _platform_start_command()).groups()
        self.assertTrue(callable(import_string(f"{module}.{attr}")))
