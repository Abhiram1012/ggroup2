# Database

The authoritative schema and reference data are Flyway migrations in `backend/src/main/resources/db/migration/`:

- `V1__initial_schema.sql` — tables, indexes, constraints and seeds for roles and permissions.
- `V2__reference_data.sql` — platform settings and reference rows.

Flyway applies them automatically when the backend starts against an empty PostgreSQL database. Use PostgreSQL 16. Backups and restore steps are in `documentation/DEPLOYMENT.md`.
