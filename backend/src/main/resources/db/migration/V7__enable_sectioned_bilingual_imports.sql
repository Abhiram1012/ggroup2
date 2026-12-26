ALTER TABLE question_import_batches
    ADD COLUMN course_id UUID REFERENCES courses(id) ON DELETE SET NULL;

ALTER TABLE question_import_batches
    ALTER COLUMN subject_id DROP NOT NULL;

UPDATE question_import_batches b
SET course_id = s.course_id
FROM subjects s
WHERE b.subject_id = s.id AND b.course_id IS NULL;

CREATE INDEX idx_question_import_batches_course ON question_import_batches(course_id, created_at DESC);

UPDATE mock_tests
SET published = FALSE, deleted_at = NOW(), updated_at = NOW()
WHERE title LIKE 'APPSC Group 2 Screening Mock 09 ·%'
   OR title LIKE 'APPSC Group 2 Screening Mock 10 ·%';

UPDATE test_series
SET title = 'APPSC Group 2 mock tests', updated_at = NOW()
WHERE title = 'Full-length Screening Mocks';

UPDATE platform_settings
SET value = 'group2.in', updated_at = NOW()
WHERE key = 'brand.name';

UPDATE platform_settings
SET value = '/group2-logo.jpg', updated_at = NOW()
WHERE key = 'brand.logoUrl';
