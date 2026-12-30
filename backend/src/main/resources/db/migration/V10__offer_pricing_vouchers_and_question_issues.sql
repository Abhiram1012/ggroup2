-- Offer pricing, original list price, voucher redemption defaults and student question issues.

ALTER TABLE courses
    ADD COLUMN IF NOT EXISTS original_price NUMERIC(10,2) CHECK (original_price IS NULL OR original_price >= 0);

-- APPSC Group 2 offer campaign: single course INR 499 (was 999), combined course INR 799 (was 1799).
UPDATE courses
SET original_price = 999.00,
    price = 499.00,
    access_days = 365,
    updated_at = NOW()
WHERE code IN ('APPSC-G2-PRELIMS', 'APPSC-G2-MAINS') AND deleted_at IS NULL;

UPDATE courses
SET original_price = 1799.00,
    price = 799.00,
    access_days = 365,
    updated_at = NOW()
WHERE code = 'APPSC-G2-COMPLETE' AND deleted_at IS NULL;

INSERT INTO course_pricing_history (course_id, price, access_days, lifetime_access, changed_by, note, effective_from)
SELECT c.id, c.price, c.access_days, c.lifetime_access, NULL,
       'Offer price campaign (was ' || COALESCE(c.original_price, c.price) || ')', NOW()
FROM courses c
WHERE c.code IN ('APPSC-G2-PRELIMS', 'APPSC-G2-MAINS', 'APPSC-G2-COMPLETE')
  AND c.deleted_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM course_pricing_history h
      WHERE h.course_id = c.id AND h.note = 'Offer price campaign (was ' || COALESCE(c.original_price, c.price) || ')'
  );

UPDATE platform_settings
SET value = '499', updated_at = NOW()
WHERE key = 'pricing.defaultPrice';

-- Vouchers: the default campaign limit is 100 redemptions. 0 remains available for an explicit unlimited voucher.
ALTER TABLE coupons ALTER COLUMN max_uses SET DEFAULT 100;
UPDATE coupons SET max_uses = 100 WHERE max_uses = 0;

CREATE TABLE IF NOT EXISTS question_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_id VARCHAR(40) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attempt_id UUID REFERENCES test_attempts(id) ON DELETE SET NULL,
    mock_test_id UUID REFERENCES mock_tests(id) ON DELETE SET NULL,
    course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    mock_test_number VARCHAR(120) NOT NULL,
    question_ref VARCHAR(300) NOT NULL,
    issue_category VARCHAR(40) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED')),
    resolution_note TEXT,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_question_issues_user ON question_issues(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_question_issues_question ON question_issues(question_id);
CREATE INDEX IF NOT EXISTS idx_question_issues_status ON question_issues(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_question_issues_mock ON question_issues(mock_test_id, mock_test_number);

-- One open report per student, question and category prevents accidental duplicate submissions.
CREATE UNIQUE INDEX IF NOT EXISTS uq_question_issue_open
    ON question_issues(user_id, question_id, issue_category)
    WHERE status IN ('OPEN', 'UNDER_REVIEW');
