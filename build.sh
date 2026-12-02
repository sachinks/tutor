#!/usr/bin/env bash
# Render build script (render.yaml buildCommand). Runs on every deploy; every step is safe to repeat.
# Migrations run here because Render's separate pre-deploy step is paid-only; a failed build keeps the old
# version live, so migrations must stay backward compatible for one release (docs/engineering/deployment.md).
set -o errexit -o nounset -o pipefail

cd backend

pip install --upgrade pip
pip install -r requirements.txt

python manage.py collectstatic --no-input
python manage.py migrate --no-input
python manage.py createcachetable
python manage.py seed_reference   # boards, classes, subjects: real reference data, needed everywhere
python manage.py seed_consent     # current consent text (DRAFT until legal review)
python manage.py ensure_superuser # first admin from DJANGO_SUPERUSER_* env vars; no-op when unset or existing

# Demo world (courses, people, history) only where explicitly allowed. Never set TUTOR_DEMO_DATA on production.
# People are created only when TUTOR_DEMO_PASSWORD is set (a secret in Render's environment).
if [ "${TUTOR_DEMO_DATA:-false}" = "true" ]; then
  python manage.py seed_demo
fi

# Bring the AI tutor's lesson index in step with published content. A no-op without TUTOR_AI_URL; an unreachable
# AI service is a warning, not a failed deploy (docs/architecture/ai-service.md §5).
# On Render's free plan the AI service sleeps when idle and needs about a minute to wake, so wake it first (≤ 90 s).
if [ -n "${TUTOR_AI_URL:-}" ] && command -v curl > /dev/null; then
  for _ in $(seq 1 18); do curl -fs -m 10 "$TUTOR_AI_URL/health" > /dev/null && break; sleep 5; done
fi
# --all: a deploy is the only time the free plan runs this (no worker or cron, backlog Q9), so also send requests
# still waiting for their retry time; otherwise lessons whose first attempt failed (e.g. the AI service was
# redeploying at the same moment) stay unindexed until a later deploy, and the tutor answers "lesson_not_ready".
python manage.py sync_ai_index --all

# Delete tutor chats past their retention period (D40). Production also runs this daily.
python manage.py purge_tutor_chats
