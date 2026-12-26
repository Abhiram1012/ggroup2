# Project progress and verification log

Last updated: 20 December 2026.

This file records what was built, how it was checked, and what is still open. The `.docx` files in the repository root (`01_*`–`06_*`) describe an older Streamlit design. They were left unchanged; the React + Spring Boot implementation follows the newer requirements instead.

## Phase status

| Phase | Scope | Status | Evidence |
|---|---|---|---|
| 1 | Repository audit, stack and data model decisions | Done | Spring Boot 3.5.16 / Java 21 backend, React 19 + Vite 8 frontend, Flyway schema V1 + reference data V2 |
| 2 | Security and identity | Done | Email/phone registration with OTP, login with lockout and rate limits, JWT access tokens, rotating HttpOnly refresh cookie, reuse detection, password reset/change, RBAC roles and permissions |
| 3 | Catalogue, pricing and entitlements | Done | Exams, subjects, topics, courses, test series, mock tests; per-course pricing history, default ₹500 and 180 days, lifetime option, coupons, admin grants/revokes |
| 4 | Payments | Done (dev verified; Razorpay code paths not exercised with live keys) | Quote, checkout, verify, webhook signature check, idempotent transaction records, refunds, CSV export |
| 5 | Exam engine and results | Done | Immutable attempt snapshots, server deadline, autosave, heartbeat time tracking, mark/clear, resume, idempotent submit, negative marking, rank/percentile, subject/topic/time analytics, review |
| 6 | AI explanations and tutor | Done (local fallback verified; live provider not exercised) | Backend-only provider, caching, labelling, usage/cost logging, per-student rate limits, reports, admin review and generation |
| 7 | Student experience | Done | Public landing, catalogue, course pages, checkout, dashboard, exam, result review, analytics, leaderboard, AI tutor, bookmarks, support, profile, notifications, dark/light theme |
| 8 | Admin console | Done | Dashboard, content, tests, question bank with XLSX/CSV/JSON import wizard and PDF builder, students and entitlements, support, finance, coupons, engagement, settings, audit log |
| 9 | Delivery | Config and docs written; Docker Compose not executed here | Dockerfiles, Nginx config, Compose file, `.env.example`, CI workflow, k6 template, README and documentation |

## Verified in this workspace

### Backend
- `mvn -B test` passes **18 unit tests**: `AccessServiceTest` (6), `HashingTest` (5), `ExamServiceScoringTest` (3), `JwtServiceTest` (4).
- The application starts against PostgreSQL 16 with Flyway migrations and answers `/actuator/health` with `{"status":"UP"}`.
- HTTP smoke flow passed: registration → dev OTP → verification → login; locked course test start returns `403 COURSE_ACCESS_REQUIRED`; quote with `GROUP210` (₹500 → ₹450); dev checkout and idempotent completion; entitlement expiry 180 days out; only purchased course unlocked; admin login; admin dashboard, users, courses, pricing history, question template and import; audit log entries; settings list.
- Exam smoke flow passed: start mock, autosave, heartbeat, mark/clear, resume, submit, idempotent resubmit, scored result, review, offline AI explanation and caching, bookmark, leaderboard with `me=true`.
- A defect found during browser testing was fixed: `GET /api/admin/users` without a search term returned 500 (`lower(bytea)` in the JPQL search). The query now uses an empty-string sentinel and returns 200 both with and without `q`.

### Frontend
- `npm run build` (TypeScript + Vite production build) passes.
- Browser walkthrough on the running app:
  - Landing page, login as demo student, dashboard, courses, course page, leaderboard, bookmarks, purchases, support, profile and AI tutor pages all rendered without console errors.
  - Dark/light theme switch persists in `localStorage`.
  - Started a 10-question mock: timer ran, palette and visited counts updated, answer save showed "Saved", mark-for-review and save-and-next worked, submit dialog showed the summary, submission redirected to the result page.
  - Result review rendered all 10 questions with correct/incorrect states and curated explanations; on-demand AI explanation returned the offline study guide labelled as fallback; bookmarking showed a toast.
  - Logged out and logged in as admin; all eight admin pages rendered, and representative dialogs (student manage, course edit, test questions) opened without errors.
- A defect found during browser testing was fixed: Vite's dev proxy forwarded the preview hostname as `Origin`, so the backend CORS filter rejected browser POST requests with 403. The dev proxy now removes `Origin` for same-origin `/api` calls; the bundled Nginx config does the same for production.

## Not verified here

| Item | Reason | What is needed |
|---|---|---|
| Live Razorpay checkout, webhook delivery and refunds | No Razorpay test/live keys | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, webhook URL registered |
| Live AI provider responses | No `AI_API_KEY` | Any OpenAI-compatible key and model name |
| Real email delivery | No SMTP server | `MAIL_HOST`, `MAIL_PORT`, credentials, `MAIL_ENABLED=true` |
| Real SMS delivery | No SMS gateway | `SMS_PROVIDER=webhook`, `SMS_API_URL`, `SMS_API_KEY` |
| S3 uploads | Local storage used | S3-compatible bucket and credentials |
| Docker Compose, Dockerfiles, Nginx config | Docker is not installed in this workspace | Run `docker compose up --build` on a host with Docker |
| Redis cache mode | Redis is not installed here | Start Redis and set `CACHE_TYPE=redis` on a staging host |
| 1,000-user load test | k6 is not installed here | Run `load-tests/k6-exam.js` against staging with provisioned users |

## Known limitations and notes

- The offline AI fallback is deliberately simple. It produces a study guide from the approved answer key and labels itself as not AI-generated; connect an AI key for real explanations and tutoring.
- The app uses stateless JWTs. With more than one backend instance, set `CACHE_TYPE=redis` so cached settings and leaderboards are shared, and use S3 storage for uploads.
- Login lockout allows 20 attempts per minute per client and locks an account for 15 minutes after 5 failed logins. Adjust in `AppProperties.Security` if needed.
- Payment provider selection is a platform setting (`payments.provider`: `dev`, `razorpay`). The settings description mentions cashfree, but only `dev` and `razorpay` are implemented.
- The `infrastructure/`, `scripts/` and `database/` folders are placeholders for operator notes and helper scripts; the authoritative schema is in `backend/src/main/resources/db/migration`.
- `out/screens/` holds screenshots taken during the browser walkthrough (landing, dashboard, exam, result, leaderboard, admin pages).
