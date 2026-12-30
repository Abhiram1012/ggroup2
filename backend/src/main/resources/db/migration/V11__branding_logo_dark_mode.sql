-- Clear built-in logo paths so the frontend uses the built-in SVG mark until an admin uploads a custom logo.
UPDATE platform_settings
SET value = '', updated_at = NOW()
WHERE key = 'brand.logoUrl'
  AND value IN ('/group2-logo.jpg', '/group2-logo.svg');

INSERT INTO platform_settings (key, value, category, description, is_public)
VALUES ('brand.logoDarkUrl', '', 'BRANDING', 'Optional logo URL for dark mode. Leave blank to use the light-mode logo.', TRUE)
ON CONFLICT (key) DO NOTHING;
