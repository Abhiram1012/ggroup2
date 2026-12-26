# API reference

Base URL in local development: `http://localhost:8080` (direct) or `http://localhost:3001` (Vite proxy). In Docker Compose the SPA calls `/api` on the same origin through Nginx.

## Conventions

- **Auth**: send `Authorization: Bearer <accessToken>` on every protected call. Access tokens live 15 minutes by default and are kept only in memory by the SPA.
- **Refresh**: the refresh token is an HttpOnly cookie named `group2_rt` scoped to `/api/auth`. `POST /api/auth/refresh` rotates it. Reuse of an old token revokes all sessions for that user. Refresh lifetime is 7 days, or 30 days with "Keep me signed in".
- **Errors**: JSON body `{ "timestamp", "status", "code", "message", "fieldErrors"? }`. Codes are stable strings such as `COURSE_ACCESS_REQUIRED`, `VALIDATION_FAILED`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `RATE_LIMITED`, `ACCESS_DENIED`.
- **Pagination**: admin lists accept `page` (0-based) and `size`; user lists return `{ content, page, size, totalElements, totalPages }`.
- **Dates**: ISO-8601 UTC instants.
- **OpenAPI**: `/v3/api-docs` and `/swagger-ui.html` are enabled by default. Disable them in production with `springdoc.api-docs.enabled=false` and `springdoc.swagger-ui.enabled=false` if you do not want a public schema.

## Public endpoints (`/api/public`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/public/settings` | Public branding, pricing defaults and feature flags |
| GET | `/api/public/overview` | Everything the landing page needs: settings, stats, published courses, exams, announcements |
| GET | `/api/public/exams` | Published examinations |
| GET | `/api/public/courses` | Published courses with price, duration and counts |
| GET | `/api/public/courses/{slug}` | Course detail with syllabus and published tests |
| POST | `/api/public/contact` | Contact form message (stored for admin) |

## Authentication (`/api/auth`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/register` | Public | Create account; sends email and SMS OTP codes (dev mode returns OTP codes in the response) |
| POST | `/verify-otp` | Public | Verify email/phone OTP and activate the account |
| POST | `/resend-otp` | Public | Resend verification code |
| POST | `/login` | Public | Sign in with email or mobile; sets `group2_rt` cookie and returns `accessToken`, `user`, `devMode` |
| POST | `/refresh` | Cookie | Rotate refresh token and get a new access token |
| POST | `/logout` | Cookie + Bearer | Revoke the current refresh token and clear the cookie |
| POST | `/forgot-password` | Public | Send a reset code |
| POST | `/reset-password` | Public | Set a new password with a valid reset code |
| POST | `/change-password` | Bearer | Change password for the signed-in user |
| GET | `/me` | Bearer | Current profile and roles |
| PUT | `/me` | Bearer | Update profile details and preferences |

## Student endpoints

### Dashboard, courses, bookmarks, leaderboard

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/me/dashboard` | Stats, pending tests, recent results, announcements |
| GET | `/api/courses/mine` | Purchased courses with entitlement state and days remaining |
| GET | `/api/courses/available` | Full catalogue marked with owned/usable/expired flags |
| GET | `/api/courses/{slug}/learn` | Course content, syllabus and tests (requires usable access) |
| GET | `/api/me/course-access/{courseId}` | Entitlement summary for a course |
| GET | `/api/bookmarks` | Saved questions with notes |
| POST | `/api/bookmarks/{questionId}` | Add or update a bookmark |
| DELETE | `/api/bookmarks/{questionId}` | Remove a bookmark |
| GET | `/api/leaderboard` | Rankings; query: `scope=OVERALL\|EXAM\|COURSE`, `courseId`, `testId`, `period=ALL\|WEEKLY\|MONTHLY`, `page`, `size` |

### Exam engine

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/tests/{testId}/start` | Start an attempt (or resume an in-progress one). Requires active course access; returns questions without answer keys |
| GET | `/api/attempts/{attemptId}` | Attempt state, server time, remaining seconds, palette counts |
| PUT | `/api/attempts/{attemptId}/answers/{questionId}` | Save answer/mark/clear and add a capped time delta |
| POST | `/api/attempts/{attemptId}/heartbeat` | Add a capped time delta for the active question |
| POST | `/api/attempts/{attemptId}/submit` | Finalize and score the attempt; idempotent |
| GET | `/api/attempts/{attemptId}/result` | Result, review questions with keys and explanations, analytics, rank and percentile |
| GET | `/api/results/mine` | Paginated result summaries for the signed-in user |

Answer save body:

```json
{
  "selectedOptionKey": "B",
  "markedForReview": false,
  "timeDeltaMs": 4000,
  "visit": true,
  "clearResponse": false
}
```

### Payments

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/payments/quote` | Price for a course after an optional coupon code |
| POST | `/api/payments/checkout` | Create a purchase and gateway order |
| POST | `/api/payments/verify` | Verify Razorpay checkout fields and activate access |
| POST | `/api/payments/dev/complete` | Complete a pending order with the dev simulator (`APP_DEV_MODE=true`, provider `dev`) |
| GET | `/api/payments/mine` | The signed-in user's purchases and receipts |
| GET | `/api/payments/{id}` | One purchase |
| POST | `/api/payments/webhook/razorpay` | Public webhook; verifies `X-Razorpay-Signature`; idempotent |

### AI learning, notifications, support

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/ai/questions/{questionId}/explanation?language=en\|te` | Cached explanation for a question in an accessible course; header/field marks AI vs offline |
| POST | `/api/ai/tutor` | Ask the tutor a question (optional `courseId`, `questionId`, `language`); rate-limited |
| POST | `/api/ai/explanations/{explanationId}/report` | Report an explanation as wrong or unclear |
| GET | `/api/notifications` | Notifications for the signed-in user |
| POST | `/api/notifications/{id}/read` | Mark one as read |
| POST | `/api/notifications/read-all` | Mark all as read |
| GET | `/api/support/tickets` | My support tickets |
| POST | `/api/support/tickets` | Create a support ticket |

## Admin endpoints (`/api/admin`)

All routes require a bearer token with an admin role and the matching permission.

| Group | Endpoints |
|---|---|
| Dashboard | `GET /dashboard` |
| Examinations | `GET/POST /examinations`, `PUT/DELETE /examinations/{id}` |
| Courses & pricing | `GET/POST /courses`, `PUT/DELETE /courses/{id}`, `GET /courses/{id}/pricing-history` |
| Syllabus | `GET/POST /subjects`, `PUT/DELETE /subjects/{id}`, `GET/POST /topics`, `PUT/DELETE /topics/{id}` |
| Test series & tests | `GET/POST /test-series`, `PUT/DELETE /test-series/{id}`, `GET/POST /mock-tests`, `PUT/DELETE /mock-tests/{id}`, `GET/PUT /mock-tests/{id}/questions` |
| Question bank | `GET/POST /questions`, `GET/PUT/DELETE /questions/{id}` |
| Import & papers | `GET /questions/import/template` (XLSX), `GET /questions/import/template/json` (JSON), `POST /questions/import/preview` (multipart XLSX/CSV/JSON), `GET /questions/import/batches`, `GET /questions/import/batches/{id}`, `PUT /questions/import/batches/{id}/rows`, `POST /questions/import/batches/{id}/commit`, `POST /question-papers/pdf` (multipart PDF + optional answer key) |
| Files | `GET /files/{id}` (authenticated download of an uploaded file) |
| Coupons | `GET/POST /coupons`, `PUT/DELETE /coupons/{id}` |
| Students & access | `GET /users`, `GET /users/{id}`, `PUT /users/{id}/status`, `POST /users/{id}/access`, `DELETE /users/{id}/access/{courseId}` |
| Finance | `GET /payments`, `POST /payments/{id}/refund`, `GET /payments/export` (CSV) |
| Announcements | `GET/POST /announcements`, `DELETE /announcements/{id}` |
| AI review | `GET /explanations`, `PUT /explanations/{id}`, `POST /explanations/generate`, `GET /explanations/reports`, `PUT /explanations/reports/{id}`, `GET /ai/usage` |
| Support | `GET /support/tickets`, `PUT /support/tickets/{id}`, `GET /contact-messages`, `PUT /contact-messages/{id}/status` |
| Settings & audit | `GET /settings`, `PUT /settings`, `GET /audit-logs` |

### Roles

`SUPER_ADMIN`, `ADMIN`, `CONTENT_MANAGER`, `SUPPORT_AGENT`, `STUDENT`. Permissions are seeded in `V2__reference_data.sql` and map to the admin groups above. A signed-in student calling any `/api/admin/**` route gets `403 ACCESS_DENIED`.

### Admin settings keys

Public keys (readable from `/api/public/settings`): `brand.*`, `pricing.*`, `leaderboard.enabled`, `ai.tutorEnabled`, `maintenance.enabled`, `maintenance.message`.

Internal keys: `payments.provider` (`dev` or `razorpay`), `ai.provider` (`auto`, `local`, `openai`), `ai.model`, `ai.monthlyRequestLimit`, `email.from`, `sms.senderId`, `seed.demoData`.

Example: switch on Razorpay after adding keys:

```http
PUT /api/admin/settings
Authorization: Bearer <admin access token>
Content-Type: application/json

{ "settings": { "payments.provider": "razorpay" } }
```
