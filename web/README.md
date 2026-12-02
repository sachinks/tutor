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

## Layout

```
web/
├─ src/app/            pages (App Router): / landing, /login, /home, /courses/[slug], /lessons/[id], /lessons/[id]/quiz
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
- Look: neutral but geeky — dark first, one accent colour, monospace for headings and numbers. All colours are CSS
  variables in `src/app/globals.css`.
- Exact versions only (`.npmrc` `save-exact`); Dependabot proposes upgrades monthly.
