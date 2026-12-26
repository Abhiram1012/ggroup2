UPDATE platform_settings
SET value = CASE key
    WHEN 'brand.name' THEN 'group2.in'
    WHEN 'brand.tagline' THEN 'Your Group 2 preparation, one step ahead.'
    WHEN 'brand.heroTitle' THEN 'Prepare with purpose. Rise with every attempt.'
    WHEN 'brand.heroSubtitle' THEN 'APPSC and TSPSC Group 2 mock tests, focused analytics and explanations in English and Telugu.'
    WHEN 'brand.logoUrl' THEN '/group2-logo.jpg'
    WHEN 'brand.faviconUrl' THEN '/favicon.svg'
    WHEN 'email.from' THEN 'group2.in <no-reply@group2.in>'
    ELSE value
END
WHERE key IN ('brand.name', 'brand.tagline', 'brand.heroTitle', 'brand.heroSubtitle', 'brand.logoUrl', 'brand.faviconUrl', 'email.from');
