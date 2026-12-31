UPDATE mock_tests
SET max_attempts = 0, updated_at = NOW()
WHERE title ILIKE '%Full Mock Test 02%' OR title ILIKE '%Speed Set%';