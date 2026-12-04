# TUTOR web app

Next.js (App Router) + TypeScript. **Screens only**: every rule (consent, entitlement, limits, mastery) lives in the
Django platform (D1, D45). The browser talks to this site only; `/api/*` is forwarded to Django (`next.config.ts`), so
the session cookie and CSRF work as same-origin.

## Run locally (WSL)

Django must be running on `:8000` (`cd backend && python manage.py runserver`), with
`DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:3000` in the repo `.env`.

```bash
cd ~/tp/tutor/web
npm install          # first time, or after package changes
npm run dev          # http://localhost:3000  (open "localhost", not 127.0.0.1: the CSRF origin must match)
```

Log in with a demo student, e.g. `esha@test.tutor` / `Test-Pass-2026` (local demo password).

## Checks

```bash
npm run check        # API types from docs/architecture/openapi.json, ESLint, tsc, Vitest, production build
```

CI runs `npm ci`, `npm audit` (production packages) and `npm run check` in the `web` job.

## End-to-end tests (Playwright)

Real browser through the whole stack: this web app → Django → AI service (mock) → PostgreSQL. They use the demo
content, three test students with their parent and three studio teachers (Physics Class 11 only) (`e2e-*@test.tutor`) that are reset
before every test, so the demo people are never touched; the studio test stops before publishing. The reset endpoint exists only with `DEBUG` and `TUTOR_DEV_TOOLS=true`.

```bash
npx playwright install --with-deps chromium   # once per machine
npm run build && npm start                    # the build under test (other terminals: Django :8000, AI :8001)
npm run e2e                                   # or ~/tp/run.sh e2e (sets the venv pythons)
npx playwright show-report                    # after a failure: screenshots and step-by-step traces
```

Servers already running are reused; missing ones are started from `playwright.config.ts` (`PLATFORM_PYTHON` /
`AI_PYTHON` point at the venvs). The tests run one at a time because they share the three accounts. In CI the `e2e`
job builds everything from scratch and uploads the report and server logs when a test fails.

## Layout

```
web/
├─ e2e/                Playwright end-to-end tests (helpers.ts: account reset, login, answer keys)
├─ src/app/            pages (App Router): / landing, /login, /home, /courses/[slug], /lessons/[id], /lessons/[id]/quiz, /courses, /path, /explore, /warmup/[slug], /programmes/[slug], /signup, /approve/[token], /children/[id], /children/new, /checkout/[id], /payments, /studio, /studio/versions/[id], /console, /console/safety
├─ src/components/     UI building blocks (ui/) and screen components with their tests (*.test.tsx)
├─ src/core/           api.ts (typed client + CSRF), auth.ts (me / login / logout hooks),
│                      learning.ts (courses, today, course page), lesson.ts (lesson, finish, quiz),
│                      tutor.ts (chat state + streaming turn), sse.ts (Server-Sent Events reader),
│                      errors.ts, format.ts (₹, plurals),
│                      api-schema.d.ts (generated, git-ignored)
├─ next.config.ts      /api/* → API_ORIGIN (default http://127.0.0.1:8000)
└─ vitest.config.ts
```

## Rules

- API types are generated from `docs/architecture/openapi.json`; a backend contract change breaks the web build until
  the screens are updated (no silent drift).
- Errors come back as Django's `{error: {code, message, fields, request_id}}`; `unwrap()` turns them into `ApiError`.
- Look (D49): light first and calm (dark follows the device), one blue accent, Lexend headings + Inter text, touch
  targets at least 44 px. All colours are tokens in `src/app/globals.css`; pages use `Page` (`src/components/ui/page.tsx`)
  for width and gutters.
- A chapter is read with the tutor beside it: `ChapterNav` | text | `TutorDock` on wide screens; below 1024 px the
  `TutorDock` turns into an "Ask the tutor" button and a bottom sheet (one instance, so it's the same conversation).
- Exact versions only (`.npmrc` `save-exact`); Dependabot proposes upgrades monthly.
