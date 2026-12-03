# FastAPI AI service for the Docker Compose stack (local evaluation; Render builds from source instead, D48).
# Build context: the repository root (see compose.yaml and .dockerignore).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app/ai

COPY ai/requirements.txt ./
RUN pip install -r requirements.txt

COPY ai/ ./
RUN useradd --create-home --uid 10001 tutor && chown -R tutor /app
USER tutor

EXPOSE 8001
HEALTHCHECK --interval=5s --timeout=5s --start-period=60s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=4)"
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn tutor_ai.main:create_app --factory --host 0.0.0.0 --port 8001"]
