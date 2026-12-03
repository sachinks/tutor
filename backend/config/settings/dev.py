"""Local development in WSL."""

from .base import *  # noqa: F401,F403
from .base import BASE_DIR, LOG_LEVEL, build_logging, env, env_bool

DEBUG = True
TUTOR_KEEP_MESSAGES = True  # dev outbox and tests read one-time codes and links
# Demo checkout on (D58). Set here, not in base.py from DEBUG: base.py is read before this file turns DEBUG on, so a
# default derived there was off in CI's e2e job (it worked locally only because .env sets DJANGO_DEBUG).
TUTOR_DEMO_PAYMENTS = env_bool("TUTOR_DEMO_PAYMENTS", True)

# Rotating log files in backend/logs/ (git-ignored except .gitkeep). Set TUTOR_LOG_DIR= (empty) to switch off.
TUTOR_LOG_DIR = env("TUTOR_LOG_DIR", str(BASE_DIR / "logs"))
LOGGING = build_logging(LOG_LEVEL, TUTOR_LOG_DIR)
