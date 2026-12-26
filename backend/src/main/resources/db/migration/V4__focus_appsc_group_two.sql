UPDATE courses
SET published = FALSE,
    purchase_enabled = FALSE,
    deleted_at = COALESCE(deleted_at, NOW()),
    updated_at = NOW()
WHERE code LIKE 'TSPSC-G2-%';

UPDATE examinations
SET active = FALSE,
    deleted_at = COALESCE(deleted_at, NOW()),
    updated_at = NOW()
WHERE code = 'TSPSC-G2';

UPDATE platform_settings
SET value = 'Full-length APPSC Group 2 practice, clear score breakdowns and explanations in English and Telugu.'
WHERE key = 'brand.heroSubtitle';
