UPDATE platform_settings
SET value = 'group2.in', updated_at = NOW()
WHERE key = 'brand.name';

UPDATE platform_settings
SET value = 'support@group2.in', updated_at = NOW()
WHERE key = 'brand.supportEmail';

UPDATE platform_settings
SET value = 'group2.in <no-reply@group2.in>', updated_at = NOW()
WHERE key = 'email.from';

UPDATE platform_settings
SET value = 'GROUP2', updated_at = NOW()
WHERE key = 'sms.senderId';

UPDATE users
SET email = replace(email, '@sopanam.example', '@group2.in'), updated_at = NOW()
WHERE lower(email) LIKE '%@sopanam.example';

UPDATE coupons
SET code = 'GROUP210'
WHERE upper(code) = 'SOPANAM10';
