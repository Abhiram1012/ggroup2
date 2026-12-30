# group2.in — Group 2 Exam Preparation Platform

**Your Group 2 preparation, one step ahead.**

group2.in is an APPSC Group 2 mock-test and preparation platform. It includes Prelims and Mains courses, timed exams, answer review and performance tracking.

- **Public site**: landing page, catalogue, course details, privacy and terms pages.
- **Pay per course**: each course has its own price (default ₹500), duration (default 180 days), lifetime option and entitlement. Buying one course never unlocks another.
- **Exam engine**: timed mocks with autosave, question palette, mark-for-review, server-side deadline, negative marking, resume, idempotent submit and full answer review.
- **Analytics**: score, accuracy, rank, percentile, subject and topic accuracy, time spent, fast/slow questions, leaderboards.
- **AI learning**: per-question explanations and a doubt-solving tutor in English and Telugu, restricted to the backend, cached, rate-limited and clearly labelled.
- **Admin console**: exams, courses and pricing, syllabus, test series and mock tests, question bank with XLSX/CSV import and PDF papers, students and entitlements, payments and refunds, coupons, announcements, AI review and usage, support tickets, settings and audit log.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form + Zod, Recharts, Framer Motion, Radix UI |
| Backend | Java 25, Spring Boot 3.5, Spring Security (JWT access + rotating refresh cookie), Spring Data JPA, Flyway, Spring Mail, Actuator, springdoc OpenAPI |
| Data | PostgreSQL 16, Redis (optional cache), local filesystem or any S3-compatible bucket |
| Integrations | Razorpay payments and webhooks, OpenAI-compatible AI endpoint, SMTP email, webhook SMS gateway |
| Delivery | Docker, Docker Compose, Nginx, GitHub Actions CI |

## Repository layout

```
backend/                 Spring Boot API, Flyway migrations, JUnit tests
frontend/                React SPA, Nginx config and Dockerfile
database/                Notes on schema and migrations
documentation/           Progress log, API reference, deployment guide
infrastructure/          Infrastructure notes and helper configs
load-tests/              k6 scenario template for the exam flow
scripts/                 Local helper scripts
docker-compose.yml       PostgreSQL + Redis + backend + frontend (Nginx)
.env.example             Every supported environment variable, grouped
.github/workflows/ci.yml Backend tests, frontend build, Docker image builds
```

## Quick start with Docker Compose

Requirements: Docker Engine 24+ with the Compose plugin.

```bash
cp .env.example .env
# Edit .env: set DB_PASSWORD and JWT_SECRET (for example: openssl rand -base64 48)
docker compose up --build
```

Open **http://localhost:3000**. The first backend start applies Flyway migrations and, when `SEED_ENABLED=true`, creates the demo accounts and catalogue.

The default `.env.example` values are for **local evaluation only** (dev payment simulator, seeded demo passwords, plain-HTTP cookies). See [documentation/DEPLOYMENT.md](documentation/DEPLOYMENT.md) for the production checklist.

## Run locally without Docker

Requirements: Java 25, Maven 3.9+, Node.js 22+, PostgreSQL 16.

```bash
# 1. Create a database and a user, then set:
#    DB_URL=jdbc:postgresql://localhost:5432/group2 DB_USERNAME=group2 DB_PASSWORD=...
#    (or edit backend/src/main/resources/application.yml for local defaults)

# 2. Backend (port 8080)
cd backend
mvn spring-boot:run

# 3. Frontend (port 3001, proxies /api to http://localhost:8080)
cd frontend
npm ci
npm run dev
```

Open **http://localhost:3001**. The Vite dev proxy removes the browser `Origin` header for `/api` calls so preview hostnames work with the backend CORS allow-list.

Backend health: `curl http://localhost:8080/actuator/health`. Swagger UI (dev): `http://localhost:8080/swagger-ui.html`.

## Demo accounts (seeded, local only)

| Role | Email | Password |
|---|---|---|
| Student (owns APPSC Group 2 Prelims) | `student@group2.in` | `Student@123` |
| Super admin | `admin@group2.in` | `Admin@12345` |
| Other leaderboard students | `priya.reddy@example.com`, `arjun.kumar@example.com` | `Student@123` |

## APPSC Group 2 mock papers

The APPSC Group 2 Prelims course includes **Mock Test 1 through Mock Test 10** from the supplied sample papers. Each has 150 questions, a 150-minute timer, +1/−0.33 marking and five 30-question sections. Each exam question displays English and Telugu together, including answer options. The original CSV papers and review workbooks are in `seed-data/papers/`.

Administrators can import a complete paper in one upload from CSV, JSON or Excel. The supplied wide bilingual columns (`question_en`, `question_te`, `option_a_en`, `option_a_te` and matching B–D columns, section/topic, answer and explanations) are supported. Excel import scans for a question header row in any sheet, including a `Questions` sheet after a summary. Section codes map into the APPSC subject categories. A 150-question paper can be previewed and assigned to one mock test as one batch.

The login page has a **Demo accounts** panel that fills these credentials. The seeded catalogue has three APPSC Group 2 courses. Coupon `GROUP210` gives 10% off (up to ₹50).

## How the main rules work

- **Per-course access**: `course_entitlements` is unique per (user, course). Starting a test, loading learn content and opening the AI tutor on protected material all require a usable entitlement on the server. Renewal extends from the current expiry. A lifetime entitlement is never shortened by a later purchase.
- **Payments**: `POST /api/payments/quote` returns the price after coupons; `POST /api/payments/checkout` creates a purchase; `POST /api/payments/verify` verifies a Razorpay checkout signature; `POST /api/payments/webhook/razorpay` handles `payment.captured` and refund events idempotently. With `APP_DEV_MODE=true` and the `payments.provider` setting set to `dev`, the checkout simulator completes payment through `POST /api/payments/dev/complete`.
- **Exam integrity**: each attempt stores an immutable snapshot of its questions. Answer keys never reach the browser before submission. Scoring, negative marking and the deadline are enforced on the server. Answers, palette state and time-on-question are saved incrementally; submit is idempotent.
- **AI**: the browser never sees the AI key. Explanations are cached per question and language, usage and cost are logged, per-student rate limits apply, and the UI labels each response as AI-generated or as the offline study guide. If no `AI_API_KEY` is set, a local study guide built from the approved answer key is returned instead and is clearly marked as not AI-generated.
- **Admin changes**: settings, prices, entitlements, refunds, account status and content changes are written to the audit log.

## Environment variables

Everything is documented inline in [.env.example](.env.example). The most important groups are:

- **Core**: `FRONTEND_URL`, `BACKEND_URL`, `CORS_ALLOWED_ORIGINS`, `APP_DEV_MODE`, `MAIL_ENABLED`, `SEED_ENABLED` and seed credentials.
- **Database / cache**: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_POOL_SIZE`, `REDIS_HOST`, `REDIS_PORT`, `CACHE_TYPE`.
- **Security**: `JWT_SECRET` (32+ bytes), `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS`, `JWT_REMEMBER_DAYS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`.
- **AI**: `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, token and cost limits.
- **Payments**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Messaging**: `MAIL_*`, `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_API_URL`.
- **Storage**: `STORAGE_PROVIDER`, `STORAGE_LOCAL_DIR`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` (+ `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` for S3).

## Tests and checks

```bash
cd backend && mvn -B test          # 18 unit tests: entitlement rules, scoring, JWT, hashing
cd frontend && npm run build      # TypeScript check + production bundle
```

The k6 scenario in [load-tests/k6-exam.js](load-tests/k6-exam.js) is a template for staging; it was **not executed** here because k6 is not installed in the build workspace.

## Documentation

- [documentation/PROGRESS.md](documentation/PROGRESS.md) — phase status, verified behaviour and open items.
- [documentation/API.md](documentation/API.md) — API conventions and endpoint reference.
- [documentation/DEPLOYMENT.md](documentation/DEPLOYMENT.md) — production checklist, integrations, backups and scaling.
- Swagger UI at `/swagger-ui.html` (dev) is generated from the controllers.

## Production checklist (short form)

1. Set `APP_DEV_MODE=false`, `SEED_ENABLED=false`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=Lax` (or `None` for split domains), and a strong 32+ byte `JWT_SECRET`.
2. Put the site behind HTTPS. Ports 80/443 are handled by your TLS terminator or a reverse proxy in front of the frontend container.
3. In **Admin → Settings**, set `payments.provider` to `razorpay`, add Razorpay keys and webhook secret, and register `https://<your-domain>/api/payments/webhook/razorpay`.
4. Add `AI_API_KEY` (or keep the offline study guide), SMTP credentials and SMS credentials if needed.
5. Use S3-compatible storage for uploads when running more than one backend instance, and back up PostgreSQL and the uploads bucket.
6. Set `CORS_ALLOWED_ORIGINS` to your public origin. The bundled Nginx proxies `/api` on the same origin.
