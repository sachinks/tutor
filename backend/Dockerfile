# Django platform for the Docker Compose stack (local evaluation; Render builds from source instead, D48).
# Build context: the repository root (see compose.yaml and .dockerignore).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app/backend

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

COPY backend/ ./
COPY docker/django-start.sh /app/docker/django-start.sh
RUN useradd --create-home --uid 10001 tutor && chown -R tutor /app
USER tutor

EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=5s --start-period=180s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)"
CMD ["sh", "/app/docker/django-start.sh"]
