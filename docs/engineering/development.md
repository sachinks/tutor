# Development guide

## Repository layout

```
tutor/
├─ backend/                 Django platform
│  ├─ config/               settings (base / dev / prod), urls, api.py (router wiring), wsgi/asgi
│  ├─ apps/<app>/           models · services · api · schemas · admin · tests · migrations
│  ├─ dev.sh                one-command local check (see below)
│  ├─ requirements.txt      runtime dependencies (pinned)
│  ├─ requirements-dev.txt  development tools (ruff)
│  └─ pyproject.toml        ruff configuration
├─ ai/                      FastAPI AI service (lesson index; tutor in progress)
├─ web/                     Next.js web app (see web/README.md)
├─ docs/                    this documentation
└─ .github/workflows/ci.yml continuous integration
```

## First-time setup (WSL / Linux)

1. Python 3.12 and PostgreSQL 16 with pgvector:
   `sudo apt install postgresql postgresql-contrib postgresql-16-pgvector`
2. Database:
   ```bash
   sudo -u postgres psql -c "CREATE ROLE tutor WITH LOGIN PASSWORD '<password>' CREATEDB;" \
                         -c "CREATE DATABASE tutor_dev OWNER tutor;"
   sudo -u postgres psql -d tutor_dev -c "CREATE EXTENSION IF NOT EXISTS vector;"
   sudo -u postgres psql -d template1 -c "CREATE EXTENSION IF NOT EXISTS vector;"   # so test databases get it too
   ```
3. Virtual environment **outside** the repo (keeps the Windows-side folder light):
   `python3 -m venv ~/.venvs/tp-platform` (or set `TUTOR_VENV` to your own path)
4. `cp .env.example .env`, then set `DATABASE_URL` and a random `DJANGO_SECRET_KEY`.
5. `cd backend && ./dev.sh`, then `python manage.py createsuperuser`.

## Daily workflow

| Task | Command (in `backend/`) |
|---|---|
| Everything: install deps, format, lint (incl. security rules), migrations, cache table, seed data, checks, dependency audit, tests with coverage (≥ 90%) | `./dev.sh` (output also in `.last_run.log`) |
| Run one app's tests (coverage shown, minimum not enforced) | `./dev.sh apps.learning` |
| Tests by hand | `python manage.py test apps --settings=config.settings.test` |
| Run the server | `python manage.py runserver` → `/api/v1/docs`, `/admin/` |
| New model change | edit `models.py` → `./dev.sh` (runs `makemigrations`) → commit the migration file |
| API change | `./dev.sh` rewrites `docs/architecture/openapi.json` (the contract); commit it, and reviewers read its diff. CI fails if it is stale |
| Authorization | Every new endpoint needs a login unless you add it to `PUBLIC` in `apps/core/test_authorization.py` (security review) |

## Seed data

| Command | Loads |
|---|---|
| `seed_reference` | Boards (CBSE, ICSE, WBBSE), Classes 6–12, disciplines and launch subjects |
| `seed_consent` | The **draft** consent text |
| `seed_demo_catalogue` | Demo course *AI Foundations*: 3 lessons, 4 skills, 9 quiz questions, a Class 8 programme |
| `seed_demo` | The whole demo world (needs `TUTOR_DEMO_DATA=true`): 5 more courses from `apps/demo/content/*.json`, programmes, 19 people incl. 4 product admins (only when `TUTOR_DEMO_PASSWORD` is set), learning history, content in review. `--reset-activity` rebuilds history. See [demo-data.md](../testing/demo-data.md) |

All are idempotent (safe to run repeatedly).

## AI service (`ai/`)

Its own virtualenv (`~/.venvs/tp-ai`) and its own check script: `cd ai && ./dev.sh` (format, lint, `mypy --strict`,
migrations + `alembic check`, pip-audit, tests with ≥ 90% coverage on a throwaway database). Run it locally with
`uvicorn tutor_ai.main:create_app --factory --port 8001 --reload`. Details: [ai/README.md](../../ai/README.md).

**Lesson index.** With the AI service running and `TUTOR_AI_URL` + `TUTOR_AI_SERVICE_TOKEN` in `tutor/.env`,
publishing a lesson sends it to the AI service straight after the publish commits. If the service was down, the
request waits in Admin → AI service → Index requests; send it (and repair anything out of step) with
`python manage.py sync_ai_index` (`--all` to skip the retry wait). A fresh database: run `sync_ai_index` once after
`seed_demo` to index every demo lesson. Manual cases: [ai-index](../testing/test-cases/ai-index.md).

## AI tutor locally (Ollama)

The AI service (milestone 5) uses your own Ollama for real AI during development; automated tests never need it
(they use the `mock` provider). Full design: [AI service](../architecture/ai-service.md).

Without Ollama, `TUTOR_AI_PROVIDER=mock` answers from the lesson text. Set `TUTOR_MOCK_WORD_DELAY_MS=100` in `.env` to
make its replies arrive word by word, like a real model, when working on the chat screen (0, the default, is instant).

1. Install Ollama **inside WSL** (not Windows), so the AI service reaches it at `http://localhost:11434`:
   `curl -fsSL https://ollama.com/install.sh | sh`, then check `curl -s localhost:11434/api/version`.
2. Pull the models:
   ```bash
   ollama pull llama3.2            # chat, 3B, ~2 GB: the default, usable on a CPU
   ollama pull nomic-embed-text    # embeddings for lesson search, ~270 MB
   ollama pull llama3.1:8b         # optional, ~4.9 GB: better answers, only worth it with an NVIDIA GPU
   ```
3. Set in `.env` (model defaults shown), then restart the AI service and run `python manage.py sync_ai_index --all`:
   ```
   TUTOR_AI_PROFILE=ollama
   TUTOR_OLLAMA_URL=http://localhost:11434
   TUTOR_OLLAMA_CHAT_MODEL=llama3.2
   TUTOR_OLLAMA_EMBED_MODEL=nomic-embed-text
   ```

**Know your machine.** Run `ollama run llama3.2 --verbose "hello"` and look at the *eval rate*. On a CPU-only laptop
(for example Intel Iris Xe graphics, which Ollama doesn't use) expect about 10–14 tokens/s for writing and about
**a minute before the first word of the first tutor reply**, because reading a ~1,300-token tutor prompt takes
~50 s on CPU. Later messages in the same chat are faster because the unchanged start of the prompt is reused
(see "Prompt layout" in the AI service doc). With an NVIDIA GPU (`nvidia-smi` works inside WSL), everything is many
times faster and `llama3.1:8b` is practical.

**Don't judge tutor quality on a local 3B model.** Locally we build and debug the machinery (lesson search, safety
rules, chat flow, Django integration). Answer quality is measured with the eval suites on the production provider.

## Optional: Gemini through the LLM gateway, and Redis

**Choosing the AI setup (D48).** One line in `.env` picks it: `TUTOR_AI_PROFILE=mock` (default, offline),
`ollama` (your Ollama, see above) or `gemini`. Then restart the AI service and re-index:
`python manage.py sync_ai_index --all` (the embedding model changed).

**Gemini (the team's development provider, D47).** Each developer uses their **own** key from Google AI Studio, only in
their own `.env`; never share or commit it. In `.env`:

```
TUTOR_AI_PROFILE=gemini
TUTOR_GEMINI_API_KEY=<your key>
```

Gemini answers and embeds (`gemini-embedding-001`); the mock answers chat if Gemini fails. Use made-up demo data only:
a free key lets Google use what you send. To keep a local Ollama as the chat fallback instead, also set
`TUTOR_GATEWAY_FALLBACK=ollama` (explicit settings override the profile).

**Redis (optional).** Without `REDIS_URL` the cache is the database cache, as on the hosted demo. To exercise the Redis
code paths (atomic rate-limit window, lockout): `sudo apt install -y redis-server && sudo service redis-server start`,
then set `REDIS_URL=redis://localhost:6379/0`. The test suite always uses an in-memory cache, so Redis behaviour is
checked separately.

## Docker: fresh-install check (D48)

Daily development runs directly in WSL (above). Docker is for trying TUTOR and for proving that a fresh clone still
installs: `compose.yaml` at the repository root builds the backend, the AI service and the web app from
`backend/Dockerfile`, `ai/Dockerfile` and `web/Dockerfile` (build context = repository root; `.dockerignore` keeps every
`.env` out of the images) and runs them with PostgreSQL + pgvector. Settings come from `docker/tutor.env` (shared,
no real secrets) and `docker/local.env` (yours, git-ignored, written by `./setup.sh`); your `.env` is never read.
Django's start-up (`docker/django-start.sh`) migrates, seeds the demo world and re-indexes the lessons on every start.
`./setup.sh` is the one entry point: it asks for the AI profile (or takes `--profile`), checks Ollama or the Gemini key,
generates your own internal secrets once, starts the stack, checks every layer plus one tutor turn
(`backend/qa/tutor_live_check.py` inside the Django container) and prints the logins. It runs on the host (bash), not in
a container, because it has to check host ports and restart the stack without giving a container control of Docker.

The CI job `docker` runs `./setup.sh --profile mock --yes` on a clean machine (fresh build, every layer checked), walks
the local journey (`backend/qa/smoke_test.py`) against it and checks that every lesson is indexed. The setup's own health
check doesn't run the smoke journey, because that creates new accounts in your database each time. Run it on purpose after changing dependencies, migrations,
Dockerfiles or start-up steps. The stack uses the same ports as the local servers (3000, 8000, 8001; database on 5433):
stop the local servers first, or move the stack with `TUTOR_DOCKER_WEB_PORT` / `_API_PORT` / `_AI_PORT` / `_DB_PORT`.
For the `ollama` profile the AI container reaches Ollama on your machine at `host.docker.internal:11434`; Ollama must
listen beyond localhost for that (`OLLAMA_HOST=0.0.0.0`).

## Web app (`web/`)

Node 22+ (24 recommended). With Django on `:8000`: `cd web && npm install && npm run dev`, then open
http://localhost:3000. `npm run check` runs everything CI runs. Details: [web/README.md](../../web/README.md).

## Logs

| Where | What |
|---|---|
| Console (`runserver` terminal) | Everything at `DJANGO_LOG_LEVEL` (default INFO), each line with the request ID |
| `backend/logs/tutor.log` | Same lines, rotated at 5 MB, 5 old files kept |
| `backend/logs/errors.log` | Errors only, with tracebacks: look here first when something returns `500` |

Find a failing request by the `request_id` from the error body: `grep <request_id> backend/logs/*.log`.
`TUTOR_LOG_DIR` in `.env` moves the files; an empty value switches files off. Log files are git-ignored.

## Development messaging

Until an SMS/email provider is connected, messages (approval links, one-time codes) are written to the server log and to
`apps.core.messaging.OUTBOX` (used by tests). Look in the `runserver` terminal to find codes and links.

## Windows + WSL notes

- The repo can live on the Windows drive (e.g. `C:\Users\<you>\Desktop\tp\tutor`) and be used from WSL through a symlink.
  Keep virtual environments and `node_modules` in WSL, not in the repo.
- Set `git config core.fileMode false` to ignore Windows permission noise.
- File watchers don't see edits made from Windows; Django's default reloader polls, and Next.js needs
  `WATCHPACK_POLLING=true`.
