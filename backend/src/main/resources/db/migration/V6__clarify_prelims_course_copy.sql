UPDATE courses
SET summary = 'Prepare with two full-length APPSC Group 2 mock papers and subject practice. Mock 09 is available in English and Telugu.',
    description = 'Practise the APPSC Group 2 Prelims exam with timed mock papers and subject-wise questions. After each attempt, review your score, accuracy and answers. Mock 09 is available in English and Telugu; Mock 10 is currently available in English.',
    updated_at = NOW()
WHERE code = 'APPSC-G2-PRELIMS' AND deleted_at IS NULL;

UPDATE mock_tests
SET description = 'A short practice set for polity, history, economy, geography and mental ability. For a full 150-question paper, choose Mock 09 or Mock 10.',
    updated_at = NOW()
WHERE title = 'APPSC Group 2 Prelims Practice Set 01 (20 Questions)';
