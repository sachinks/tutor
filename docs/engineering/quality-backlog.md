# Quality backlog

TUTOR is a production product. This page lists every known gap between the current code and industry-standard quality,
found by reviewing the code against the standards in [standards.md](standards.md). Items are closed in order of
priority; nothing here is "optional polish".

Priority: **P1** fix before the next feature milestone · **P2** fix before staging · **P3** fix before public launch.

| # | Area | Gap today | Industry-standard target | Priority |
|---|---|---|---|---|
| Q6 | Testing | Hand-built fixtures repeated across tests | `factory_boy` factories per app; tests split into `tests/` packages by feature | P2 |
| Q7 | Type safety | No static type checking | `mypy` + `django-stubs` in CI, strict on `services.py` and new code | P2 |
| Q9 | Background work | Messages go to an in-process list; no queue, retries or scheduling. The AI lesson index is only reconciled when tutor-platform deploys (`sync_ai_index` in build.sh), so a tutor-ai-us deploy that changes the embedding model (e.g. mock v1 → v2, 2026-12-02) leaves the hosted tutor answering "off-topic" until the platform deploys again | Background task queue (Django tasks framework or Celery/RQ) with retries; real SMS/email provider behind an interface; a scheduled `sync_ai_index` (every few minutes) so the index heals itself after any AI service deploy. Until then: after a tutor-ai deploy, redeploy tutor-platform | P2 → P1 before real students |
| Q10 | Privacy (legal) | 30-day deletion of unapproved accounts and withdrawn-consent data isn't implemented | Scheduled, idempotent deletion jobs with audit entries and tests | P2 |
| Q11 | Observability | Request IDs, global error handler and rotating local logs done; logs are plain text, no error tracking or metrics | JSON log format for the hosted service; error tracking (e.g. Sentry); latency and error metrics | P2 |
| Q14 | Developer workflow | Checks run only via `dev.sh` / CI | `pre-commit` hooks (ruff, formatting, large-file and secret checks) | P3 |
| Q15 | Data integrity | Soft-deleted users can still appear in some queries | Default managers exclude `deleted_at`; explicit `all_objects` for admin/audit | P2 |
| Q16 | Code hygiene | API modules call a private service helper (`_current_consent_text`) | Public service functions only across module boundaries | P3 |
| Q18 | Scale | Rate limits and lockouts use Django's database cache (a read and a write per limited request) | Code is ready (#54: Redis cache + atomic Lua sliding window, checked against a real Redis 8 on 2026-12-01): add Render Key Value and set `REDIS_URL` once traffic justifies it | P3 |
| Q22 | Tests | `apps.tutor.tests.FailureTests.test_lesson_not_indexed_and_timeouts_have_their_own_messages` failed once in a full backend run (got a plain response instead of a stream) and passed on its own and on the next full run; likely timing on WSL `/mnt/c` | Find the timing dependency (relay deadline or streamed-response path) and make the test deterministic; if it repeats in CI, raise to P1 | P2 |
| Q24 | Tests | Entitlements created "now" sometimes counted as not started a moment later (tester-account test 403, my-courses test empty, 2026-12-01): WSL2 steps its clock back slightly when it resyncs. Fixed by `CLOCK_SKEW_ALLOWANCE` (5 s) on the start check in `Entitlement.active_for` | Watch the next runs; close if no recurrence | P3 |
| Q23 | Tests | LLM gateway paths where both providers fail, and embedding failover, are untested (gateway.py 82%); Gemini provider is tested only with fakes (67%) | Add the failure-path tests; test Gemini against the real API before relying on it | P3 |
| Q21 | Performance | Streaming no longer holds a worker (ASGI + async relay, #53) but tutor turns have never been load-tested | Load-test concurrent tutor turns with Locust before real students | P2 |
| Q20 | Dependencies | `ai/` tests: Starlette 1.7 warns that its TestClient on `httpx` is deprecated in favour of `httpx2` | When FastAPI/Starlette document the replacement, switch the test client and pin it; until then the warning is harmless | P3 |
| Q25 | AI (offline) | The mock tutor misses definitions written as "… is the **X**: …" in lessons and answers off-topic | The planned lesson-quoting mock (D48) recognises every definition form used in the seed lessons, with a test per form | P3 |
| Q17 | Load | Locust scenarios exist (`qa/locustfile.py`) but have never been run on production-like infrastructure | Run against a staging copy of production, record p95 per endpoint against NFR-PERF-1 before launch | P3 |

Closed so far: Q19 (atomic throttle via Redis Lua, #54), Q1 (DB pagination), Q2 (N+1 + query-budget tests), Q3 (rate limits + login lockout), Q4 (role-based
publishing and role management), Q5 (coverage gate), Q8 (pip-audit, ruff `S`, Dependabot), Q13 (`check --deploy` in CI), Q12 (OpenAPI contract snapshot checked in CI)
— see decisions D19–D22.

When an item is done, delete its row and record the change in the decision log if it changed a design decision.
