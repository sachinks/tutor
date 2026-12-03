#!/bin/sh
# Django container start-up: bring the database up to date, load the demo world, index the lessons with the AI
# service, then serve. Every step is safe to repeat, so restarting the container keeps your data.
set -e
python manage.py migrate --noinput
python manage.py createcachetable
python manage.py seed_reference
python manage.py seed_consent
python manage.py seed_demo
python manage.py sync_ai_index --all
exec python manage.py runserver 0.0.0.0:8000 --noreload
