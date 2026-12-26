# Deployment guide

This guide covers a single-server Docker Compose deployment, the production checklist, and the external integrations. Commands marked "verify on staging" were not run in the build workspace because Docker, Redis, k6 and the paid providers were not available there.

## 1. Architecture in production

```
Internet (HTTPS)
      │
      ▼
TLS terminator / reverse proxy  ──►  frontend container (Nginx :80)
                                      ├── static React SPA + SPA fallback
                                      └── /api/*  ──►  backend container (:8080)
                                                          ├── PostgreSQL 16
                                                          ├── Redis (optional cache)
                                                          ├── S3-compatible storage (uploads)
                                                          └── external APIs: Razorpay, AI, SMTP, SMS
```

- Only the frontend container should be reachable from the internet. Compose binds the backend to `127.0.0.1:8080` for local health checks and Swagger; do not expose it publicly.
- The backend is stateless (JWT access tokens, database-backed refresh tokens). You can run several backend containers behind a load balancer if you set `CACHE_TYPE=redis` and `STORAGE_PROVIDER=s3`.
- Flyway runs automatically at backend start and applies `V1__initial_schema.sql` then `V2__reference_data.sql`.

## 2. First deployment with Docker Compose

On a host with Docker Engine 24+ and the Compose plugin:

```bash
git clone <your-repo> group2 && cd group2
cp .env.example .env
# Edit .env — see the table below for the production values
docker compose up -d --build
docker compose ps
docker compose logs -f backend | head -40
curl http://127.0.0.1:8080/actuator/health   # {"status":"UP"}
```

Put your TLS terminator (Caddy, Traefik, Nginx on the host, or a cloud load balancer) in front of `http://127.0.0.1:${WEB_PORT}` and forward the `Host`, `X-Forwarded-For` and `X-Forwarded-Proto` headers. The backend uses `server.forward-headers-strategy: framework`.

### Production values in `.env`

| Variable | Local default | Production |
|---|---|---|
| `APP_DEV_MODE` | `true` | `false` — disables the dev payment simulator and OTP echo |
| `SEED_ENABLED` | `true` | `false` after initial content is created (do not seed demo passwords in production) |
| `SEED_ADMIN_PASSWORD`, `SEED_STUDENT_PASSWORD` | demo values | strong unique values, or keep seeding off |
| `JWT_SECRET` | placeholder | random 32+ byte secret, for example `openssl rand -base64 48` |
| `DB_PASSWORD` | placeholder | long random password |
| `COOKIE_SECURE` | `false` | `true` (HTTPS only) |
| `COOKIE_SAME_SITE` | `Lax` | `Lax` when the site and API share a registrable domain; `None` only for a split-domain setup over HTTPS |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | `https://exam.example.com` (comma-separated for multiple origins) |
| `FRONTEND_URL`, `BACKEND_URL` | `http://localhost:3000` | `https://exam.example.com` |
| `MAIL_ENABLED` | `false` | `true` with SMTP settings |
| `CACHE_TYPE` | `simple` | `redis` when you run more than one backend instance (verify on staging) |
| `STORAGE_PROVIDER` | `local` | `s3` with bucket settings (verify on staging) |
| `WEB_PORT` | `3000` | port your TLS terminator forwards to |

You can also run the backend jar directly with `SPRING_PROFILES_ACTIVE=production`. That profile forces `app.dev-mode=false`, `app.cookie.secure=true` and `app.seed.enabled=false`. The Compose file does not set this profile by default because the local trial needs the opposite values.

### Health and logs

- Health: `GET /actuator/health` on the backend (no auth).
- Metrics: `GET /actuator/metrics` requires a valid bearer token. For least exposure in production, narrow `management.endpoints.web.exposure.include` in `application.yml`.
- Logs: `docker compose logs -f backend frontend postgres`. In dev mode, email and SMS OTPs are logged and included in the API response for local testing only.

## 3. Payments with Razorpay

1. Create a Razorpay account and generate API keys (Test mode first).
2. Put `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in `.env` and restart the backend.
3. Sign in as super admin → **Settings & audit log** → set `payments.provider` to `razorpay` → save.
4. In the Razorpay dashboard add a webhook:
   - URL: `https://<your-domain>/api/payments/webhook/razorpay`
   - Events: `payment.captured`, `payment.failed`, `refund.processed` (refund events enable refund reconciliation).
   - Use the same secret as `RAZORPAY_WEBHOOK_SECRET`.
5. Run a test purchase with a Razorpay test card. Confirm that:
   - the purchase becomes `PAID`,
   - a `course_entitlements` row becomes active with the course duration (180 days by default),
   - repeated webhook deliveries do not double-credit (transaction rows use an idempotency key),
   - the amount matches the purchase amount in paise before activation (the webhook rejects mismatches).

Notes:
- Coupons apply at quote/checkout time and are recorded in `coupon_redemptions`.
- A purchase is per course. Renewal extends the existing expiry from its current end date; a lifetime entitlement stays lifetime.
- If the provider is set to `razorpay` but keys are missing: in dev mode the app falls back to the simulator; in production checkout returns `503 PAYMENTS_NOT_CONFIGURED`.
- Refunds are issued from **Admin → Payments & coupons** and are written to the audit log.

## 4. AI provider

Group2 calls any OpenAI-compatible chat completions endpoint from the backend only. The API key never reaches the browser.

| Setting | Meaning |
|---|---|
| `AI_PROVIDER=auto` | Use the configured provider when `AI_API_KEY` is set; otherwise return the offline study guide |
| `AI_PROVIDER=local` | Always use the offline study guide (labelled as not AI-generated) |
| `AI_PROVIDER=openai` | Force the OpenAI-compatible provider; if the call fails the backend falls back safely and records the event |
| `AI_BASE_URL` | Base URL of the compatible API, for example `https://api.openai.com/v1` |
| `AI_MODEL` | Model name, for example `gpt-4o-mini` |
| `AI_MAX_OUTPUT_TOKENS` | Output cap per request |
| `AI_INPUT_COST_PER_MILLION`, `AI_OUTPUT_COST_PER_MILLION` | Cost rates used to estimate spend in the usage log |

Behaviour:
- Explanations are generated per question and language, cached in the database, and shown with an "AI-generated" label. Admin-generated explanations are auto-approved but flagged for review.
- Per-student request limits (default 40 per hour) and a monthly limit setting protect spend.
- Students can report an explanation; admins resolve reports in **AI & announcements**.
- Usage, token counts and estimated cost per request are visible to admins.

## 5. Email and SMS

- **Email**: set `MAIL_ENABLED=true` and `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_SMTP_AUTH`, `MAIL_SMTP_TLS`. Sender address is the platform setting `email.from`. Used for verification codes, password resets, purchase receipts and support replies.
- **SMS**: `SMS_PROVIDER=dev` logs messages only. `SMS_PROVIDER=webhook` sends `POST SMS_API_URL` with `Authorization: Bearer <SMS_API_KEY>` and JSON body `{ "to": "<phone>", "message": "<text>", "senderId": "<sms.senderId setting>" }`. Use a gateway or small adapter that accepts this contract.
- Sender ID is configured in **Settings → SMS**.

## 6. Storage

- `STORAGE_PROVIDER=local` stores uploads under `STORAGE_LOCAL_DIR` (Compose volume `uploads`). Fine for a single backend instance.
- `STORAGE_PROVIDER=s3` stores objects in an S3-compatible bucket using bucket, region and optional endpoint (`S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`). The AWS SDK uses the standard credential chain, so set `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (or an instance role).
- Files are served only through authenticated `GET /api/admin/files/{id}`.

## 7. Backups and recovery

- Database: `docker compose exec postgres pg_dump -U group2 -Fc group2 > backups/group2-$(date +%F).dump`. Restore with `pg_restore`.
- Uploads: back up the `uploads` volume, or enable bucket versioning when using S3.
- Keep `.env` in a secret manager, not in the repository.
- Redis holds only cache data; losing it does not lose purchases, attempts or results.

## 8. Scaling notes

- Vertical scaling is enough for typical Group 2 mock cohorts. For horizontal scaling, run several backend containers, set `CACHE_TYPE=redis` so leaderboard and public overview caches are shared, and switch storage to S3.
- PostgreSQL connection pool defaults to 30 per backend instance (`DB_POOL_SIZE`). Keep the total below the database `max_connections`.
- Exam saves are small, indexed updates. The heaviest admin operations are question import and PDF generation, which run as authenticated multipart requests with a 20 MB file limit.
- Actuator health has Redis and mail indicators disabled so a cache or mail outage does not mark the API unhealthy; monitor those dependencies separately.

## 9. CI/CD

`.github/workflows/ci.yml` runs on every push and pull request:

1. **backend**: `mvn -B test` with Java 25.
2. **frontend**: `npm ci` and `npm run build` with Node 22.
3. **docker**: builds both images after the first two jobs pass.

Add your registry login and push/deploy steps in your fork or deployment pipeline. The Compose file is ready for a single-host deploy via `docker compose up -d --build`.

## 10. Staging verification checklist

- [ ] `docker compose up --build` starts all four services; `curl /actuator/health` returns UP.
- [ ] Flyway migrations applied; demo content visible only when seeding is on.
- [ ] HTTPS login sets a `Secure` refresh cookie; refresh, logout and reuse detection behave correctly.
- [ ] Razorpay test payment end to end, including webhook signature verification and duplicate webhook delivery.
- [ ] AI explanation and tutor with a real key; check labels, caching, usage log and monthly cap.
- [ ] SMTP and SMS OTP delivery and password reset.
- [ ] S3 upload and authenticated download.
- [ ] Run `load-tests/k6-exam.js` with a user pool sized for the target concurrency; record p95 latency and error rate.

## 11. Vercel frontend, Render backend, and Neon

The repository includes a Render Blueprint (`render.yaml`) for the backend and a Vercel build config (`frontend/vercel.json`) for the SPA. Import this repository into Render first, then create the Vercel project with `frontend/` as its root directory.

### Render

1. Create a Render Blueprint from this repository and review the `group2-backend` web service.
2. Enter the secret environment values directly in Render when prompted: `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`. Do not put them in the repository or an `.env` file.
3. After creating the service, set `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` to the production Vercel origin (for example, `https://<project>.vercel.app`).
4. Keep `MAIL_ENABLED=false`. The Blueprint uses the Neon PostgreSQL connection and S3 endpoint, region, and bucket configured for this deployment. It sets secure cross-site cookies for Vercel-to-Render authentication.
5. Confirm `/actuator/health` reports `UP` before wiring the frontend to the backend.

The backend reads Render's `PORT` automatically. Neon credentials are separate environment variables; the committed `DB_URL` contains no username or password. Rotate any credentials previously shared in chat and enter the replacements in Render's dashboard.

### Vercel

1. Import the same GitHub repository and set **Root Directory** to `frontend`.
2. Set the production environment variable `VITE_API_BASE_URL` to `https://<render-service>.onrender.com/api`, then deploy.
3. Re-deploy whenever the backend URL changes. Set the exact Vercel production origin in Render's `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS`.

The frontend keeps `/api` as its default base URL for the existing local Nginx/Vite workflows. Vercel uses the configured absolute API URL; refresh requests use the same origin and credentials policy.
