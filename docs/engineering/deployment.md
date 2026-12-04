# Deployment

**Live now (demo/staging, D24, D29):** the Django platform runs on Render from `main` using the blueprint in
[`render.yaml`](../../render.yaml) and [`build.sh`](../../build.sh), with Neon Postgres (Singapore).
Hosted URL: `https://tutor-platform-ovlg.onrender.com` (free tier: the first request after idle takes up to a minute).
After each deploy, run the smoke test against it:
`python qa/smoke_test.py --hosted --base https://tutor-platform-ovlg.onrender.com` (from `backend/`). Hosted mode is read-only: it creates no accounts and needs no tester tools (health, HTTPS and security headers, public catalogue, anonymous access refused, tester tools off). The full sign-up → consent → quiz journey runs only locally (`python qa/smoke_test.py`).
The AI service runs as `tutor-ai-us` (below); the web app as `tutor-web` (below, D55). The worker is still planned.

## Target

| Component | Platform | Notes |
|---|---|---|
| Django platform | Render web service (root directory `backend/`) | `gunicorn config.asgi` with uvicorn workers · settings `config.settings.prod` |
| AI service | Render web service (root directory `ai/`) | Reachable only with the service token |
| Worker | Render background worker | Indexing, messages, scheduled deletions |
| Web app | Render web service `tutor-web` (root directory `web/`, Node) | `next start`; `/api/*` forwarded to the platform; see "Web app on the hosted demo" |
| Database | Neon PostgreSQL + pgvector | Direct (non-pooled) connection string; project `tutor`, branch `production`, database `tutor`, role `tutor_owner`, pgvector 0.8.0 |

Render's free Postgres is **not** used: free instances expire after 30 days.

## Build and release (Django)

`build.sh` runs, from `backend/`:

```bash
pip install -r requirements.txt
python manage.py collectstatic --no-input
python manage.py migrate                  # before traffic switches; a failed build keeps the old version live
python manage.py createcachetable         # the cache holds rate limits and login lockouts
python manage.py seed_reference && python manage.py seed_consent   # reference data + consent text
python manage.py ensure_superuser         # first admin from DJANGO_SUPERUSER_* (free tier has no shell); never changes existing accounts
[ "$TUTOR_DEMO_DATA" = "true" ] && python manage.py seed_demo_catalogue   # demo environments only
```

Start command (render.yaml): `gunicorn config.asgi:application -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT --workers 2 --timeout 120`.
ASGI workers so a streamed tutor reply doesn't hold a worker (Q21); 2 workers fit the free instance's memory.
`REDIS_URL` is optional: without it the cache is the database cache; with it (Render Key Value) rate limits use an
atomic Redis sliding window.

Health check path: `/api/v1/health` (200 when the database answers, 503 otherwise). Render deploys only after GitHub CI
passes (`autoDeployTrigger: checksPass`) and switches traffic only when the new version's health check succeeds.

## Environment variables (production)

| Variable | Example / note |
|---|---|
| `DJANGO_SETTINGS_MODULE` | `config.settings.prod` |
| `DJANGO_SECRET_KEY` | long random string (never reuse dev's) |
| `DATABASE_URL` | Neon **direct** (non-pooled) connection string: hostname without `-pooler`, `sslmode=require`. Direct because migrations run on every deploy and Django uses session-level Postgres features the transaction pooler breaks; with 2 gunicorn workers we need ~2 connections |
| `DJANGO_ALLOWED_HOSTS` | `api.tutor.org.in` (demo: `tutor-platform-ovlg.onrender.com`; a wrong value makes every request `400`) |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://tutor.org.in,https://app.tutor.org.in` |
| `DJANGO_COOKIE_DOMAIN` | `.tutor.org.in` |
| `FRONTEND_URL` | `https://tutor.org.in` (used in approval links) |
| `DJANGO_HSTS_SECONDS` | start at `3600`, raise to `31536000` once HTTPS is proven |
| `TUTOR_TRUSTED_PROXIES` | `1` on Render (the default in prod settings). Wrong value = rate limits keyed on the proxy's IP |
| `DJANGO_SUPERUSER_EMAIL`, `DJANGO_SUPERUSER_PASSWORD` | First admin, created once by `build.sh`. Strong password; change it after first login |
| `TUTOR_DEMO_DATA` | `true` on the demo/staging service only; unset in production |
| `DJANGO_HSTS_PRELOAD` | leave unset for the API host (preload applies to the apex domain) |

## Release checklist

- [ ] CI green on the commit being released (includes `check --deploy`, `pip-audit`, coverage ≥ 90%)
- [ ] Migrations reviewed (no destructive change without a data plan)
- [ ] Deployed to staging and smoke-tested (sign-up → approval → lesson → quiz)
- [ ] Production deploy; health check green; smoke test repeated
- [ ] Rollback plan: redeploy the previous commit; migrations must be backward compatible for one release

## Daily jobs

Run once a day (a Render cron job, or any scheduler that runs a management command against the platform):

| Command | What it does |
|---|---|
| `python manage.py purge_children` | Deletes children's data 30 days after consent was withdrawn (and not restored) or never given (M5, D69); `--dry-run` only counts |
| `python manage.py purge_tutor_chats` | Deletes ordinary tutor chats 90 days after their last message (D40) |
| `python manage.py sync_ai_index` | Re-queues lessons the AI index is missing or holds in an old version (D37) |

Not scheduled on the free hosted demo yet; needed before real students.

## AI service on the hosted demo (D41)

Before any change to the AI service's hosting, rehearse it locally: `ai/rehearse_hosted.sh` runs Render's build
and start commands with the hosted settings and checks health, hidden docs, the service token, lesson indexing from
Django and one real student tutor turn; it ends with `REHEARSAL: PASS` or `REHEARSAL: FAIL`.

One-time set-up, in this order. Passwords and tokens go only into the Neon SQL editor and Render; never into git,
chat or files.

1. **Neon role.** In the Neon SQL editor, connected as the owner role, run (replace `<password>` with a fresh random
   value from `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`):

   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   CREATE ROLE tutor_ai WITH LOGIN PASSWORD '<password>';
   GRANT CONNECT ON DATABASE tutor TO tutor_ai;
   GRANT tutor_ai TO CURRENT_USER;  -- PostgreSQL 16: needed before creating a schema owned by another role
   CREATE SCHEMA IF NOT EXISTS ai AUTHORIZATION tutor_ai;
   ```

   The role can create and use tables only in schema `ai`; Django's tables in `public` stay out of its reach (M7).
   It needs no database-wide `CREATE` privilege: the migrations create schema `ai` only when it is missing. (The
   first hosted deploy, before that change, needed `GRANT CREATE ON DATABASE tutor TO tutor_ai`; revoke it with
   `REVOKE CREATE ON DATABASE tutor FROM tutor_ai;` once a deploy with the change is live.)
   Build its **direct** (non-pooled) connection string: the owner's string with `tutor_ai:<password>` as user and
   password.
2. **Render service `tutor-ai-us`** (Oregon: Gemini refuses requests from Render Singapore, D47). It is defined in
   `render.yaml` (the Blueprint), so merging it to `main` makes Render create the service (Blueprint → sync). Then open
   `tutor-ai-us` → Environment and set the two secret values:
   `AI_DATABASE_URL` (step 1) and `TUTOR_AI_SERVICE_TOKEN` (a new random value, ≥ 32 characters), and deploy. Until
   they are set its first deploy fails, which is expected. `https://<service>.onrender.com/health` then answers
   `{"ok": true, "db": true, "provider": "mock", "provider_ok": true}`.
3. **Django.** On `tutor-platform` add `TUTOR_AI_URL` (the https URL from step 2) and the same
   `TUTOR_AI_SERVICE_TOKEN`. The redeploy runs `sync_ai_index`, which indexes every published lesson: the deploy log
   shows `Reconciled: … published, 0 indexed, … queued` and `Sent: … done`.
4. **Check.** As an enrolled demo student, start a tutor chat and send a message (TC-AIT-01). The first message after
   the AI service has slept can take up to a minute.

Rotating the token: set `TUTOR_AI_SERVICE_TOKEN_PREVIOUS` on `tutor-ai-us` to the old value and a new
`TUTOR_AI_SERVICE_TOKEN` on both services; remove `…_PREVIOUS` after both have redeployed.

### Choosing the AI setup on Render (D48)

`render.yaml` names no AI provider. `tutor-ai-us` reads `TUTOR_AI_PROFILE` (`mock` or `gemini`; Ollama is refused on a
hosted service), which Render asks for once when the Blueprint is first created and which is changed afterwards in the
dashboard (`tutor-ai-us` → Environment). Render ignores `sync: false` keys on later Blueprint syncs and keeps
environment variables the Blueprint doesn't list, so dashboard values survive every deploy. Variables set explicitly
(`TUTOR_AI_PROVIDER`, `TUTOR_GATEWAY_*`) override the profile.

To change the setup (for example `mock` → `gemini`):

1. `tutor-ai-us` → Environment: set `TUTOR_AI_PROFILE`, and for `gemini` your own `TUTOR_GEMINI_API_KEY` (never in git
   or chat). Save; the service redeploys. If the key is missing the new version fails its health check and Render keeps
   the previous one running.
2. Check `https://tutor-ai-us.onrender.com/health`: `"provider": "gateway"` for `gemini`, `"mock"` for `mock`.
3. **Redeploy `tutor-platform`**: its build wakes the AI service, then runs `sync_ai_index --all`, which re-embeds every
   lesson because the embedding model changed (deploy log: `Sent: … done`). Until then the hosted tutor answers
   `lesson_not_ready` or treats questions as off-topic (backlog Q9). `--all` matters: without it, lessons whose first
   attempt failed while the AI service was redeploying wait for their retry time, which a free-plan service only
   reaches at the next deploy (seen 2026-12-02).
4. Check: `python qa/tutor_live_check.py` (hosted password) and read the reply: a real answer, not "(Demo tutor)".

**The team's hosted demo uses `gemini`** (Gemini answers and embeds; the mock answers chat if Gemini fails and never
supplies embeddings), with made-up demo data and adult testers only (D47). It runs in **Render's Oregon region**: the
Gemini API refuses requests from Render Singapore as an unsupported location (`400 FAILED_PRECONDITION`, seen
2026-12-02). The database stays in Singapore, so each tutor turn pays a few transatlantic round trips. `/health` shows
`primary_ok` (Gemini) and `fallback_ok` (mock); when a Gemini call fails, the log shows Google's code and status.
Free-tier limits apply (requests per minute and per day); when they run out the gateway answers with the mock for chat,
and lesson re-indexing waits for the next deploy.

**Production** (`TUTOR_ENV=production`, real students) is the operator's responsibility: the AI service refuses the mock
(also as gateway fallback) and a laptop's Ollama, and logs a reminder to check that the provider's terms and plan
allow users under 18; the Django admin home shows the same reminder on every deployed instance. `seed_demo` refuses
the public `.env.example` demo password on any deployed instance.

## Web app on the hosted demo (D55)

`tutor-web` is defined in `render.yaml`. It is the only address testers use; the platform URL stays for the API, the
admin and the smoke test.

- **Build:** `npm ci && npm run build` in `web/`; the build generates API types from
  `docs/architecture/openapi.json`, so a change to that file redeploys the web app too (build filter).
- **`API_ORIGIN`** (set by hand, needed when building): the platform's https URL. `/api/*` on the web app is forwarded
  there, so login cookies and CSRF work as same-origin.
- **On `tutor-platform`:** add the web app's URL to `DJANGO_CSRF_TRUSTED_ORIGINS` (keep the platform's own) and set
  `FRONTEND_URL` to it, so links in messages to parents open the web app.
- **Visitor IPs:** behind the web app, Django would see the web server as the client for everyone (one shared
  rate-limit bucket; the web server's IP in consent records). The web app's proxy (`web/src/proxy.ts`) therefore sends
  `X-Tutor-Client-IP` with the secret `TUTOR_WEB_PROXY_TOKEN`; Django trusts that header only with the secret
  (`apps/core/http.client_ip`). Both services read the visitor's IP from Cloudflare's `CF-Connecting-IP`
  (`TUTOR_CLIENT_IP_HEADER`, D56): Render puts Cloudflare in front of every service and appends an undocumented
  number of internal hops to `X-Forwarded-For` (the first hosted check recorded `10.x` addresses), which is kept
  only as the fallback. Render generates the secret on
  `tutor-web` and copies it to `tutor-platform` (`fromService`); rotate by regenerating it on `tutor-web` and
  redeploying both.
- **Sign-up is closed** on the hosted demo (`TUTOR_SIGNUP_OPEN=false`): no student or parent sign-up and no adding a
  child, because codes and approval links can't reach anyone yet (no SMS/email provider) and the consent text is a
  draft. Testers use the demo accounts. The web app reads `GET /api/v1/site` and hides the sign-up links, and shows a
  "Test version with made-up data" banner whenever `TUTOR_DEMO_DATA` is on.
- **Check after deploy:** the web URL opens with the banner; log in as a demo student, open a chapter, ask the tutor
  (`stream_check` on the platform URL measures streaming); as the demo parent, pause a demo child and turn the account
  back on: the two audit log entries in the Django admin show your own IP, not the web server's.

