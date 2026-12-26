UPDATE users
SET email = replace(email, '@group2.example', '@group2.in'), updated_at = NOW()
WHERE lower(email) LIKE '%@group2.example';
