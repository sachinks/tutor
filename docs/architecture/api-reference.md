# API reference

Base URL `/api/v1`. The live, always-accurate schema is generated from code: **`/api/v1/docs`** (interactive) and
`/api/v1/openapi.json`. This page explains conventions and lists every endpoint with its status.

## Conventions

| Topic | Rule |
|---|---|
| Format | JSON; `snake_case`; ISO-8601 UTC timestamps; money in integer paise |
| Auth | Django session cookie (HttpOnly; Secure in prod; SameSite=Lax). Get a CSRF token from `GET /auth/csrf` and send it as `X-CSRFToken` on POST/PATCH/PUT/DELETE |
| IDs | UUIDs in paths |
| Lists | `?page=1&page_size=20` (max 50) → `{"results": [...], "page", "page_size", "total"}` |
| Errors | `{"error": {"code": "...", "message": "...", "fields": {...}}}` |
| Service auth | Django → AI service: `Authorization: Bearer <service token>` (planned) |

Every error body also carries `request_id` (same value as the `X-Request-ID` response header).

### Error codes

| HTTP | code | Meaning |
|---|---|---|
| 400 | `validation_error` | Field errors in `fields` |
| 400 | `invalid_credentials` / `invalid_code` | Wrong login, or wrong/expired one-time code |
| 401 | `not_authenticated` | Log in first |
| 403 | `forbidden` | Wrong account type or role |
| 403 | `consent_required` | Student is waiting for, or lost, parental consent |
| 403 | `contact_not_verified` | Parent must verify mobile/email first |
| 403 | `not_entitled` | Lesson needs an enrolment |
| 403 | `payments_unavailable` | No checkout here: the demo checkout needs `TUTOR_DEMO_PAYMENTS` and demo data (D58) |
| 403 | `signup_closed` | New accounts are switched off here (`TUTOR_SIGNUP_OPEN=false`, the hosted demo, D55) |
| 404 | `not_found` | |
| 409 | `already_registered` / `already_has_guardian` / `conflict` | State doesn't allow the action |
| 409 | `consent_changed` | The consent text changed after the parent read it; show the new text and ask again (D54) |
| 410 | `link_expired` | Approval link expired or already used |
| 429 | `limit_reached` | Rate or daily limit. Rate limits add a `Retry-After` header (seconds) |
| 500 | `server_error` | Unexpected failure; details are only in the server log, found by `request_id` |
| 429 | `login_locked` | Too many wrong passwords for this email/mobile; wait 15 minutes or reset the password |
| 503 | `consent_text_missing` | Setup problem: no active consent text |
| 409 | `lesson_not_ready` | The lesson has no published content yet (tutor) |
| 429 | `daily_limit_reached` | The student used today's tutor messages (`TUTOR_TUTOR_DAILY_LIMIT`, per IST day) |
| 503 | `feature_unavailable` | The feature needs a service this environment doesn't have (D28), e.g. the AI tutor without an AI service |

### Rate limits

Per client IP unless noted; values are defaults in `TUTOR_THROTTLE_RATES` and can be tuned per environment.

| Scope | Endpoints | Default |
|---|---|---|
| `api` | every endpoint (per user when logged in) | 600 / minute |
| `login` | `POST /auth/login` | 30 / minute |
| `signup` | `POST /auth/signup/student`, `/auth/signup/parent`, `/parent/children` | 30 / hour |
| `otp` | `POST /auth/otp/send`, `/auth/otp/verify`, `/auth/password/reset` | 30 / hour |
| `consent_link` | `/consent/link/{token}` (view, approve, report) | 60 / hour |
| `consent_send` | resend approval link, change parent contact (per user) | 10 / hour |
| `tutor` | `POST /tutor/conversations/{id}/messages` (per user) | 20 / minute (plus the daily limit, 50 messages) |

Separately, 10 wrong passwords for one email/mobile lock that login for 15 minutes (`login_locked`).

Permission shorthand: **Public** · **Auth** (any logged-in user) · **Student✓** (student with active consent) ·
**Parent** · **Owner**.

## Implemented

### System

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/health` | Public | `{ok, db}` for platform health checks |
| GET | `/site` | Public | `{signup_open, demo}`: the web app hides sign-up when closed and shows the tester banner on a demo (D55) |

### Auth and profile

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/auth/csrf` | Public | Sets the CSRF cookie, returns the token |
| POST | `/auth/otp/send` | Public | Send a code (`verify_contact` / `login` / `reset_password`); silent for unknown contacts |
| POST | `/auth/otp/verify` | Public | Verify a contact, or log in with a code |
| POST | `/auth/password/reset` | Public | Reset password with a code |
| POST | `/auth/signup/student` | Public | Create a student (status `awaiting_consent`); sends the parent approval link and a code to the student |
| POST | `/auth/signup/parent` | Public | Create a parent; sends a verification code |
| POST | `/auth/login` | Public | Log in with email or mobile + password |
| POST | `/auth/logout` | Auth | Log out |
| GET | `/me` | Auth | Profile, verification flags, student status, children, roles |

### Consent

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/consent/requests/resend` | Student | Resend the approval link (3/day) |
| PATCH | `/consent/requests/parent-contact` | Student | Replace the parent contact; old links expire |
| GET | `/consent/current` | Public | `{consent_version, consent_text}`: the text a parent reads before adding a child or turning an account back on (D54) |
| GET | `/consent/link/{token}` | Public | Child's first name, class, current consent text |
| POST | `/consent/link/{token}/approve` | Parent (verified) | `{relationship, accept: true, consent_version?}` → student active; `409 consent_changed` if the version read is no longer current |
| POST | `/consent/link/{token}/report` | Public | "Not my child": blocks the request |
| POST | `/parent/children` | Parent (verified) | Create a child account (active) with consent: child's details + `{accept: true, consent_version}` (`409 consent_changed` if not current); sends the child a code to verify their own contact |
| POST | `/parent/children/{id}/consent/withdraw` | Parent (guardian) | Pause the child's account |
| POST | `/parent/children/{id}/consent/restore` | Parent (guardian) | Reactivate = consent again: `{accept: true, consent_version}` (`409 consent_changed` if not current) |
| GET | `/parent/children/{id}/progress` | Parent (guardian) | Child, courses with progress (as `/student/courses`), mastery summary by level, last 5 quizzes, lessons finished, streak. Never tutor chat text (D40). Anyone else: 404 |
| GET | `/parent/children/{id}/export` | Parent (guardian) | A JSON file of everything held about the child (D69); audited |
| POST | `/parent/children/{id}/delete` | Parent (guardian) | `{confirm: child's first name, now: bool}` → `{deleted, deletes_on}`; pauses at once, deletes after 30 days or now (D69) |
| GET | `/parent/alerts` | Parent (verified) | `[{kind: safety\|waiting\|inactive\|weak, tone, child_id, child_name, title, body, href, at}]`, most serious first (D65) |
| GET | `/parent/children/{id}/report` | Parent (guardian) | `{period_start, period_end, facts{active_days, lessons_finished[], quizzes, average_percent, newly_mastered[], needs_practice[], tutor_questions, tutor_topics[], streak_days}, text, written_by_ai, prompt_version, created_at}` for the 7 days ending today (D66). Anyone else: 404 |
| GET | `/parent/children/{id}/tutor` | Parent (guardian) | `{days, topics[{lesson_title, course_title, questions, last_at}], flagged[{conversation_id, lesson_title, course_title, flagged_at, categories[], severity, status, messages[{role, text, created_at, flagged}]}]}`: topics without text; whole chats only with a high or critical flag (D13, D64); audited. Anyone else: 404 |

### Catalogue (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/catalogue/facets` | Disciplines with subjects, boards, classes 6–12, path stages |
| GET | `/catalogue/items` | Courses and programmes; filters `type`, `class_number`, `board`, `subject`, `stage` |
| GET | `/courses/{slug}` | Course page: skills, boards, modules and lessons (free / has content). For a logged-in student with consent it also returns `enrolled` and, per lesson, `access` (`free` \| `open` \| `locked`) and `finished`; `null` for everyone else |
| GET | `/programmes/{slug}` | Programme page with its courses |
| GET | `/lessons/{id}/preview` | Free-module lesson content (no tutor) |

### Learning and quizzes

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/lessons/{id}` | Student✓ + entitled | Published lesson content, skills, `has_quiz`, `quiz_in_progress` (an unsubmitted quiz attempt: the tutor gives hints only until it is submitted); marks opened |
| POST | `/lessons/{id}/finish` | Student✓ + entitled | Mark finished; returns course completion and next lesson |
| POST | `/lessons/{id}/quiz/start` | Student✓ + entitled | Start or resume a quiz; questions without answers |
| POST | `/attempts/{id}/hint` | Student✓ (owner) | `{position}` → next hint; costs 25% credit |
| POST | `/attempts/{id}/answers` | Student✓ (owner) | `{position, choice_index}` → correct?, explanation, misconception, mastery |
| POST | `/attempts/{id}/submit` | Student✓ (owner) | Score, per-skill change, course completion, next lesson |
| GET | `/student/today` | Student✓ | Next lesson, review item, streak |
| GET | `/student/record` | Student✓ | Mastery, completed courses, quiz history, lessons finished |
| GET | `/student/courses` | Student✓ | Home screen: enrolled courses plus courses started through free lessons; per course `enrolled`, `lessons_total`, `lessons_finished`, `percent`, `completed`, `next_lesson`. Only lessons with published content count. Unfinished first |

### AI tutor

The tutor comes with a course enrolment (the free module does not include it). Chats are kept 90 days after their
last message (D40); flagged chats until the flag is closed plus 90 days.

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/tutor/conversations` | Student✓ + entitled | `{lesson_id, mode}` → new chat with today's usage; `503 feature_unavailable` without an AI service |
| GET | `/tutor/usage` | Student✓ | Today's tutor messages `{used, limit, left}` (IST day), for the chat before its first question |
| GET | `/tutor/conversations?lesson_id=` | Student✓ | Own recent chats, newest first (20) |
| GET | `/tutor/conversations/{id}` | Student✓ (owner) | Messages (student and tutor, with citations) and today's usage |
| DELETE | `/tutor/conversations/{id}` | Student✓ (owner) | Delete; a flagged chat is only hidden from the student |
| POST | `/tutor/conversations/{id}/messages` | Student✓ + entitled (owner) | `{message ≤ 500, mode}` → **Server-Sent Events**: `meta` {mode, conversation_id} → `delta` {text}… → `final` {message_id, text, mode, blocked, replaced, off_topic, citations[{label, heading}], helplines[{name, phone, note}], personal_data_hidden} or `error` {code: tutor_unavailable \| tutor_timeout \| lesson_not_ready \| server_error, message}. Checks (consent, entitlement, AI service, daily limit) answer with JSON errors before the stream starts. Only the `final` event is stored; a failed turn doesn't count against the limit. `final.text` replaces whatever was streamed. Sent with `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no` so proxies (Next.js gzip, nginx) don't hold the stream back; measure with `backend/qa/stream_check.py`. |

### Enrolment and payments (demo checkout, D58)

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/enrolment-requests` | Student✓ | `{product_type, product_id}` → a request to the child's parents (201; asking again returns the pending one, 200); parents get a message. 409 if free, already owned or no parent |
| GET | `/student/enrolment-requests` | Student | The student's requests and their status |
| GET | `/parent/requests` | Parent (verified) | Requests from the parent's children: pending first, then the last 10 answered |
| POST | `/parent/requests/{id}/decline` | Parent (guardian) | Decline; the child may ask again |
| POST | `/parent/requests/{id}/pay-demo` | Parent (guardian) | `{method: upi | card | netbanking}` + `Idempotency-Key` header → a paid order and an entitlement, no money moved. Only where `TUTOR_DEMO_PAYMENTS` and `TUTOR_DEMO_DATA` are both on (else `403 payments_unavailable`). Paying twice returns the same order |
| GET | `/parent/payments` · `/parent/payments/{id}` | Parent | Orders with receipt numbers (`TUT-YYYYMMDD-XXXXXX`); refunded ones show the date |

Refunds are manual in v1 (Django admin → Orders → "Refund selected payments"): access ends at once and the refund is
audited.

### Exploratory test (D60)

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/exploratory` | Public | `{version, questions[{id, text, options[{id, text}]}]}`; what an option means stays on the server |
| POST | `/exploratory/score` | Public | `{answers: {q1: "q1o3", …}, class_number?}` → `{top_area, areas[{key, label, percent, blurb}], suggestions[]}`; stores nothing; all 12 answers required |
| POST | `/exploratory/results` | Student✓ | Same body → saves the result on the student's profile (opt-in, S3); 201 |
| GET | `/student/exploratory` | Student✓ | The latest saved result, or 204 |

### Warm-up check (D61)

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/warmup/{course_slug}/start` | Student✓ | A new warm-up with its first question `{stem, options}` (201) |
| POST | `/warmup/attempts/{id}/answer` | Student✓ (owner) | `{choice_index}` → the next question, or `status: done` with `result{skills[{code, name, ready, in_this_course}], bridge_lessons[], ready_count, course_skill_count}`; 409 once done |
| GET | `/warmup/attempts/{id}` | Student✓ (owner) | The same, for a reload |

### Console (D63)

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/console/home` | Super admin, operations, curriculum lead | `{roles, numbers{students_active, students_awaiting, students_paused, parents, signups_7d, learners_7d, lessons_finished_7d, quizzes_7d, tutor_questions_7d, enrolments, revenue_30d_paise, paid_orders_30d}, queues[{key, label, count, href}], activity{days[14], lessons_finished[], quizzes[], tutor_questions[], learners[]}, courses[{slug, title, enrolled, lessons_finished_7d}], mastery{mastered, developing, weak}, tutor{replies_7d, blocked_7d, replaced_7d, off_topic_7d, avg_latency_ms, tokens_7d, flags_open}, generated_at}`. Money fields are `null` for curriculum leads |

### Teacher applications (D68)

| Method | Path | Who | Returns |
|---|---|---|---|
| POST | `/auth/signup/teacher` | Public (closed when sign-up is closed, D55; throttled) | `201` the new teacher's `me`; body: name, contact, password, `subjects[], class_numbers[], boards[], roles[author\|batch_teacher], mode, city, qualifications, experience, sample` |
| GET | `/me/application` | The applicant | Their application with `status` (submitted, approved, rejected), `note` and `granted[]` |
| GET | `/console/applications?status=` | Operations, super admin | `{status, counts, applications[]}` |
| POST | `/console/applications/{id}` | Operations, super admin | `{decision: approve\|reject, note, grants[{role, subject, class_number}]}`: grants only within what was asked (or reviewer); decline needs a note; `409` once decided |

### Live batches (D67)

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/batches` | Public (a logged-in student: their class, and centre batches only in their city) | `[{id, slug, title, course_title, course_slug, class_number, mode, city, centre, schedule, starts_on, ends_on, price_paise, seats, seats_left, teacher{name, bio}, enrolled}]` |
| GET | `/batches/{slug}` | Public | The batch plus `summary, address, upcoming[sessions], sessions_total, my_attendance`; `meeting_url` only for enrolled students |
| GET | `/student/sessions` | Student✓ | Upcoming classes (14 days) in running batches, with meeting links |
| GET | `/student/attendance` | Student | Per batch: `held, present, late, absent, recent[]` |
| GET | `/parent/children/{id}/attendance` | Parent (guardian) | The same for a child; anyone else 404 |
| GET | `/teach/batches` | Batch teacher (own), operations, super admin | Batches with `students, held, next_session` |
| GET | `/teach/batches/{id}` | The batch's teacher, operations, super admin | `roster[{id, full_name, class_number, attended}]` (names and classes only), `sessions[]` with counts, `skills[]` the class finds hard |
| GET / PUT | `/teach/sessions/{id}/attendance` | The batch's teacher, operations, super admin | PUT `{marks[{student_id, status: present\|late\|absent}]}`; roster students only (`400`), not before 15 minutes before the start (`409 too_early`); audited |

Joining a batch uses `POST /enrolment-requests` with `product_type: "batch"` (`409 batch_full` when no seats are left) and the parent's demo checkout.

### Safety queue (D64)

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/console/safety?status=open\|reviewed\|closed` | Operations, super admin | `{status, counts{open, reviewed, closed}, flags[{id, severity, category, category_label, stage, status, parent_visible, student_name, class_number, lesson_title, created_at, reviewed_by, reviewed_at, note}]}`, critical first |
| GET | `/console/safety/{id}` | Operations, super admin | The flag with the whole chat (`messages[]`); audited |
| POST | `/console/safety/{id}` | Operations, super admin | `{status: reviewed\|closed, note}`; closing needs a note (`400 note_required`); audited |

### Content studio (D62)

Roles come from role grants (author, reviewer, curriculum lead, super admin) scoped by subject and class; other users get `403`.

| Method | Path | Who | Returns |
|---|---|---|---|
| GET | `/studio/home` | Studio role | `{roles, lessons[{id, title, course_title, published_version_no, can_author, can_review, can_publish, working}], to_review[], to_publish[]}` |
| POST | `/studio/lessons/{id}/drafts` | Author | A new draft copied from the live text (`201`), or the open version (`200`) |
| GET | `/studio/versions/{id}` | Any studio role on the lesson | `{…, status, sections[], live_sections[], comments[], allowed{edit, submit, review, publish}, checklist[]}` |
| PUT | `/studio/versions/{id}` | Author (own, draft or changes requested) | `{sections[{heading, text}], ai_used}` → the version |
| POST | `/studio/versions/{id}/submit` | Author (own) | Status `in_review` |
| POST | `/studio/versions/{id}/review` | Reviewer (not the author) | `{decision: approve\|request_changes, comment, checklist[4 bools]}`; approve needs every tick, changes need a comment (`400`) |
| POST | `/studio/versions/{id}/publish` | Curriculum lead / super admin | Publishes an approved version and re-indexes the tutor |
| POST | `/studio/versions/{id}/assist` | Author (editable version) | `{heading, notes}` → `{text, provider}`; `503 feature_unavailable` without an AI service, `503 tutor_unavailable` when it fails |

## Planned

| Area | Endpoints |
|---|---|
| Commerce (real payments) | `POST /orders` (Idempotency-Key), `POST /orders/{id}/confirm`, `POST /webhooks/razorpay` (Razorpay replaces the demo checkout; entitlements only from verified webhooks) |
| Teacher studio | Outlines, question versions, media upload (lesson versions, review and AI assist are implemented, D62) |
| Admin (custom) | Roll back, AI usage limits, settings, refunds (home and dashboard implemented, D63) |

## AI service interface (internal)

Called only by Django, with a service token. Full contract (request/response shapes, streaming events, failure rules):
[AI service design §3](ai-service.md#3-django--ai-service-contract).

| Method | Path | Called when |
|---|---|---|
| GET | `/health` | Platform health check |
| PUT / DELETE | `/v1/lessons/{id}/index` | A lesson version is published / retired (via the Django outbox) |
| GET | `/v1/index/status` | `sync_ai_index` reconciles published versions with the index |
| POST | `/v1/tutor/turns` | Student sends a tutor message (streamed) |
| POST | `/v1/safety/check` | Classifying text outside a tutor turn |
| POST | `/v1/grading/short-answer` | A written answer is submitted (after the tutor) |
| POST | `/v1/assist/section` | An author asks for an AI draft of one lesson section (D62) |
| POST | `/v1/reports/weekly` | A parent opens a child's page and today's weekly note isn't written yet (D66) |
