/**
 * k6 load test for the Sopanam exam engine.
 *
 * This script is a scenario template. It has NOT been executed in the build
 * workspace (k6 is not installed there). Run it against a staging deployment
 * with a pool of pre-provisioned student accounts that each own an active
 * course with at least one published, unattempted mock test.
 *
 * Each virtual user logs in with its own account:
 *   email = `${STUDENT_EMAIL_PREFIX}${__VU}${STUDENT_EMAIL_DOMAIN}`
 * Example: STUDENT_EMAIL_PREFIX=loaduser STUDENT_EMAIL_DOMAIN=@example.com
 *          -> loaduser1@example.com, loaduser2@example.com, ...
 * For a single-user sanity run set VUS=1 and provide STUDENT_EMAIL / STUDENT_PASSWORD.
 *
 * Usage:
 *   k6 run \
 *     -e BASE_URL=https://staging.example.com \
 *     -e STUDENT_EMAIL_PREFIX=loaduser -e STUDENT_EMAIL_DOMAIN=@example.com \
 *     -e STUDENT_PASSWORD='LoadTest@123' \
 *     -e VUS=100 -e DURATION=3m \
 *     load-tests/k6-exam.js
 */
import http from 'k6/http';
import { check, fail, sleep } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const PASSWORD = __ENV.STUDENT_PASSWORD || 'Student@123';
const VUS = Number(__ENV.VUS || 1);
const DURATION = __ENV.DURATION || '1m';

export const options = {
  scenarios: {
    exam_takers: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2000'],
    checks: ['rate>0.98'],
  },
};

function emailForVu() {
  if (__ENV.STUDENT_EMAIL) return __ENV.STUDENT_EMAIL;
  const prefix = __ENV.STUDENT_EMAIL_PREFIX || 'loaduser';
  const domain = __ENV.STUDENT_EMAIL_DOMAIN || '@example.com';
  return `${prefix}${__VU}${domain}`;
}

function jsonHeaders(token) {
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function parseBody(res) {
  try {
    return res.json();
  } catch (e) {
    return null;
  }
}

export default function () {
  // 1. Login and keep the short-lived access token in this VU only.
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ identifier: emailForVu(), password: PASSWORD, rememberMe: false }),
    { headers: jsonHeaders(null), tags: { name: 'auth_login' } },
  );
  if (!check(loginRes, { 'login 200': (r) => r.status === 200 })) {
    fail(`login failed for ${emailForVu()}: ${loginRes.status} ${loginRes.body}`);
  }
  const token = parseBody(loginRes).accessToken;

  // 2. Find an owned, usable course.
  const mineRes = http.get(`${BASE_URL}/api/courses/mine`, {
    headers: jsonHeaders(token),
    tags: { name: 'courses_mine' },
  });
  check(mineRes, { 'my courses 200': (r) => r.status === 200 });
  const courses = parseBody(mineRes) || [];
  const course = courses.find((c) => c.usable);
  if (!course) fail(`no usable course for ${emailForVu()} — provision an entitlement first`);

  // 3. Load the course tests and pick one that can be started.
  const learnRes = http.get(`${BASE_URL}/api/courses/${course.slug}/learn`, {
    headers: jsonHeaders(token),
    tags: { name: 'course_learn' },
  });
  check(learnRes, { 'course learn 200': (r) => r.status === 200 });
  const tests = (parseBody(learnRes)?.detail?.tests) || [];
  const test = tests.find(
    (t) => t.published && t.assignedQuestions > 0 && !t.hasInProgressAttempt
      && (t.maxAttempts === 0 || t.attemptsUsed < t.maxAttempts),
  );
  if (!test) fail(`no startable test for ${emailForVu()} — add attempts or reset the test user`);

  // 4. Start the attempt. The server owns the deadline.
  const startRes = http.post(`${BASE_URL}/api/tests/${test.id}/start`, '{}', {
    headers: jsonHeaders(token),
    tags: { name: 'exam_start' },
  });
  if (!check(startRes, { 'start 200': (r) => r.status === 200 || r.status === 201 })) {
    fail(`start failed: ${startRes.status} ${startRes.body}`);
  }
  const attempt = parseBody(startRes);
  const attemptId = attempt.attemptId;
  const questions = attempt.questions || [];
  check(attempt, { 'attempt has questions': () => questions.length > 0 });

  // 5. Answer every question, with a heartbeat between saves and a capped time delta.
  questions.forEach((q, index) => {
    const option = (q.options && q.options[0] && q.options[0].key) || null;
    const saveRes = http.put(
      `${BASE_URL}/api/attempts/${attemptId}/answers/${q.questionId}`,
      JSON.stringify({
        selectedOptionKey: option,
        markedForReview: index % 5 === 0,
        timeDeltaMs: 4000,
        visit: true,
        clearResponse: false,
      }),
      { headers: jsonHeaders(token), tags: { name: 'exam_save_answer' } },
    );
    check(saveRes, { 'save answer 200': (r) => r.status === 200 });

    if (index % 3 === 0) {
      const hbRes = http.post(
        `${BASE_URL}/api/attempts/${attemptId}/heartbeat`,
        JSON.stringify({ questionId: q.questionId, timeDeltaMs: 3000 }),
        { headers: jsonHeaders(token), tags: { name: 'exam_heartbeat' } },
      );
      check(hbRes, { 'heartbeat 200': (r) => r.status === 200 });
    }
    sleep(Math.random() * 1.5 + 0.5);
  });

  // 6. Submit and read the server-scored result.
  const submitRes = http.post(`${BASE_URL}/api/attempts/${attemptId}/submit`, '{}', {
    headers: jsonHeaders(token),
    tags: { name: 'exam_submit' },
  });
  check(submitRes, { 'submit 200': (r) => r.status === 200 });

  const resultRes = http.get(`${BASE_URL}/api/attempts/${attemptId}/result`, {
    headers: jsonHeaders(token),
    tags: { name: 'exam_result' },
  });
  check(resultRes, {
    'result 200': (r) => r.status === 200,
    'result is scored': (r) => parseBody(r)?.score !== undefined,
  });

  sleep(1);
}
