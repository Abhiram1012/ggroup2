# Infrastructure

Deployment assets live at the repository root so that Docker Compose contexts resolve in one place:

- `docker-compose.yml` — PostgreSQL, Redis, backend and frontend (Nginx) services.
- `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf` — image builds and reverse proxy config.
- `.github/workflows/ci.yml` — backend tests, frontend build and Docker image builds.
- `.env.example` — all supported environment variables.

See `documentation/DEPLOYMENT.md` for the production checklist and TLS/proxy guidance.
