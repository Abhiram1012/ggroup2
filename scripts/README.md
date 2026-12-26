# Scripts

Useful commands while developing locally:

```bash
# Backend unit tests
cd backend && mvn -B test

# Backend run (default profile, PostgreSQL required)
cd backend && mvn spring-boot:run

# Frontend dev server (http://localhost:3001, proxies /api to :8080)
cd frontend && npm run dev

# Frontend production build
cd frontend && npm run build

# Load test template (requires k6 and pre-provisioned staging users)
k6 run -e BASE_URL=https://staging.example.com -e STUDENT_EMAIL=student@group2.in load-tests/k6-exam.js
```
