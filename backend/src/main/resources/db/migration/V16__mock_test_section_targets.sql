-- Subject-wise question targets for a mock test, stored as subjectId -> target count.
ALTER TABLE mock_tests ADD COLUMN IF NOT EXISTS section_targets JSONB NOT NULL DEFAULT '{}'::jsonb;
