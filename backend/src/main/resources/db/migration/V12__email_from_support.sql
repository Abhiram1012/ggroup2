UPDATE platform_settings
SET value = 'group2.in <support@group2.in>', updated_at = NOW()
WHERE key = 'email.from';

UPDATE platform_settings
SET value = 'support@group2.in', updated_at = NOW()
WHERE key = 'brand.supportEmail';