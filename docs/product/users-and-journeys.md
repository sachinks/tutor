# Users and journeys

Each step is marked **Implemented** (backend API exists and is tested), **Web** (also has a screen in the web app,
`web/`) or **Planned**. The hosted demo runs the web app at `tutor-web` with sign-up closed (D55).

## Student

| # | Step | What happens | Rules | Status |
|---|---|---|---|---|
| S1 | Browse | Home, catalogue, 5-stage path, featured courses and batches | No account needed; centre batches shown only to Kolkata visitors | Web: catalogue `/courses` (D51, programmes too), learning path `/path` and programme pages `/programmes/[slug]` (D59); live classes `/batches` (D67) |
| S2 | Course page | Skills taught, modules and lessons, price, free first module | Programme pages skip courses already completed and reduce the price pro rata | Implemented, Web (`/courses/[slug]`; pro-rata planned) |
| S3 | Exploratory test | 12 questions, about 10 minutes; result across Science / Commerce / Humanities / AI & Technology | Nothing saved unless the student opts in after consent | Implemented, Web (`/explore`, D60; questions DRAFT for review) |
| S4 | Sign up | Name, class, board, city, own mobile/email, password, **parent's contact** | No date of birth stored; own contact verified by code | Implemented, Web (`/signup`; own contact verified on home, D50) |
| S5 | Waiting for parent | Can browse and read free lessons; resend link (3/day) or change parent contact | No enrolment, payment, tutor or stored learning data | Implemented, Web (home: resend link, change parent contact) |
| S6 | Warm-up check | 10–15 adaptive questions that step down to earlier-class skills | Produces first mastery scores and bridge lessons | Implemented, Web (`/warmup/[course]`, D61) |
| S7 | Choose and enrol | Course, programme or batch → request to parent → parent pays | Access only after server-verified payment | Web with the demo checkout (D58): ask a parent to unlock on a course, programme or batch page (D67); real payments (Razorpay) planned |
| S8 | Today | Next lesson, one weak-skill review, next batch session, streak | Chosen from the learner record | Implemented, Web (home Today card incl. free-lesson courses, D52; next live class, D67) |
| S9 | Lesson + AI tutor | Lesson sections; tutor panel with Explain / Socratic / Hint | Answers only from published content; ~50 messages/day | Implemented, Web (chapter with the tutor beside it, D40, D49; Explain / Guide me / Hint; numbered sources, D57) |
| S10 | Quiz | About 5 questions, hints (each costs 25% of credit), instant feedback, misconception notes | Answers never sent to the browser in advance | Implemented, Web (`/lessons/[id]/quiz`) |
| S11 | My record | Mastery per skill, completed courses, quiz history, attendance | Parent sees the same record | Implemented (attendance: API and batch page, D67) |

## Parent

| # | Step | What happens | Rules | Status |
|---|---|---|---|---|
| P1 | Approval link | Sees who asked, what data is collected and why; approves or reports "not my child" | Must verify own contact first; consent stored with the exact text version and IP; link valid 7 days | Implemented, Web (`/approve/[token]`, D50, D54) |
| P2 | Add a child directly | Parent creates the child's account; consent given in the same step | Child needs own email or mobile in v1 (C8) | Implemented (web `/children/new`, D54) |
| P3 | Dashboard | All children: activity, trend, sessions, pending requests, alerts | | First version in the web app (D53): each child's status, chapters finished, courses, streak; pending course requests (D58); alerts (D65); live-class attendance on the child page (D67) |
| P4 | Checkout | Approve and pay a child's request (UPI/card/netbanking) | Idempotent; entitlement from verified webhook only | Web with the demo checkout (D58): requests on the parent's home, checkout (UPI / card / netbanking), no money moves |
| P5 | Payments | History, receipts, active enrolments | | Web (D58): payments list and printable receipts |
| P6 | Child's progress | Plain-language mastery, quizzes, attendance, tutor topic summary | Full tutor transcripts not shown by default; safety-flagged chats shown in full | Implemented in the web app (D53): mastery by level, recent quizzes, courses; tutor topics and flagged chats in full (D64); live-class attendance (D67) |
| P7 | Weekly report | Email + in-app summary written by AI from learner-record facts | | In-app implemented, Web (child page "This week", D66); email waits for the messaging provider |
| P8 | Consent settings | Withdraw (pauses at once) or restore consent; export or delete child's data | Data deleted 30 days after withdrawal unless restored | Implemented, Web: pause / turn back on (D53); download data and delete after 30 days or now (D69) |

## Teacher (author, reviewer, batch teacher)

Roles are granted per subject and class. A person may hold several roles but **never reviews their own work**.

| # | Step | What happens | Status |
|---|---|---|---|
| T1 | Apply | Subjects, classes, boards, roles, mode, qualifications | Implemented, Web (`/teach-with-us`, D68) |
| T2 | Application status | Applied → under review → approved per subject/class/role | Implemented, Web (teacher home, D68) |
| T3 | Teacher home | Roles, drafts, review queue, upcoming sessions | Implemented, Web (`/studio`, D62); upcoming sessions with batches |
| T4 | Content studio | Write lessons (sections become tutor chunks) and questions (skill, difficulty, hints, misconceptions); AI assist output is labelled "AI draft" | Lessons implemented, Web (`/studio/versions/[id]`, "Draft with AI", D62); question editing planned |
| T5 | Review queue | Checklist (facts, reading level, skill tag, no answer giveaway); approve or request changes | Implemented, Web (D62) |
| T6 | Batch teacher | Roster (names and classes only), meeting link per session, attendance, class skills summary | Implemented, Web (`/teach`, D67) |

## Admin

| # | Screen | Who | Status |
|---|---|---|---|
| A1 | Admin home (numbers and queues) | All admin roles | Implemented, Web (`/console`, D63) |
| A2 | Users and roles | Super admin | Implemented in Django admin |
| A3 | Catalogue and curriculum (outlines, skills, prerequisites, programmes, prices) | Curriculum lead | Implemented in Django admin |
| A4 | Publishing (publish, roll back; re-indexes tutor content) | Curriculum lead | Publish implemented, Web (studio, D62) with tutor re-index; roll back planned |
| A5 | Batches and centres | Operations | Implemented in Django admin (D67) |
| A6 | Tutor applications | Operations | Implemented, Web (`/console/applications`, D68) |
| A7 | Payments and support (manual refunds in v1) | Operations | Manual refunds in Django admin (Orders, D58); web screen planned |
| A8 | Safety and AI (flags, usage, limits) | Operations | Safety queue implemented, Web (`/console/safety`, D64); AI usage on the console (D63); limits in settings |
| A9 | Audit log (read-only) | All admin roles | Implemented |
| A10 | Dashboards | Leadership | Implemented, Web (`/console`: 14-day activity, courses, mastery, tutor health, D63) |

A written **safety escalation procedure** (who is alerted when a child shows distress in a tutor chat, how fast, when parents
are told) must be agreed with the privacy/legal owner **before launch**. The software raises and routes flags; people decide.
