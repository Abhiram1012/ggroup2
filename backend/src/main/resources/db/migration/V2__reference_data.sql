-- Roles, permissions and configurable defaults.

INSERT INTO roles (name, description) VALUES
 ('SUPER_ADMIN', 'Full platform control, including administrators and settings'),
 ('ADMIN', 'Operational administrator'),
 ('CONTENT_MANAGER', 'Manages courses, questions, tests and AI explanations'),
 ('SUPPORT_AGENT', 'Helps students and handles support requests'),
 ('STUDENT', 'Learner with access to purchased courses');

INSERT INTO permissions (name, description) VALUES
 ('DASHBOARD_VIEW', 'View the admin dashboard'),
 ('EXAM_MANAGE', 'Create and edit examinations, subjects and topics'),
 ('COURSE_MANAGE', 'Create and edit courses and publish content'),
 ('PRICING_MANAGE', 'Change prices, access duration, coupons and refunds'),
 ('QUESTION_MANAGE', 'Create, edit, import and publish questions'),
 ('TEST_MANAGE', 'Create and configure test series and mock tests'),
 ('USER_MANAGE', 'Manage students, accounts and course access'),
 ('PAYMENT_MANAGE', 'View payments and process refunds'),
 ('ANNOUNCEMENT_MANAGE', 'Send announcements and notifications'),
 ('AI_REVIEW', 'Review and edit AI-generated explanations'),
 ('SUPPORT_MANAGE', 'Reply to and close support tickets'),
 ('SETTINGS_MANAGE', 'Change platform settings and branding'),
 ('AUDIT_VIEW', 'View admin audit logs');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.name = 'SUPER_ADMIN';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.name = 'ADMIN' AND p.name <> 'SETTINGS_MANAGE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.name IN
 ('DASHBOARD_VIEW', 'EXAM_MANAGE', 'COURSE_MANAGE', 'QUESTION_MANAGE', 'TEST_MANAGE', 'AI_REVIEW')
WHERE r.name = 'CONTENT_MANAGER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.name IN
 ('DASHBOARD_VIEW', 'USER_MANAGE', 'SUPPORT_MANAGE', 'ANNOUNCEMENT_MANAGE')
WHERE r.name = 'SUPPORT_AGENT';

INSERT INTO platform_settings (key, value, category, description, is_public) VALUES
 ('brand.name', 'Sopanam', 'BRANDING', 'Platform name shown across the site', TRUE),
 ('brand.tagline', 'Every step counts.', 'BRANDING', 'Short brand tagline', TRUE),
 ('brand.heroTitle', 'Climb higher. Your Group 2 rank starts with the right practice.', 'BRANDING', 'Landing page hero heading', TRUE),
 ('brand.heroSubtitle', 'Exam-focused mock tests, deep performance analytics and AI explanations in English and Telugu — built for APPSC and TSPSC Group 2 aspirants.', 'BRANDING', 'Landing page hero subtitle', TRUE),
 ('brand.logoUrl', '', 'BRANDING', 'Optional logo URL; leave blank to use the built-in mark', TRUE),
 ('brand.faviconUrl', '', 'BRANDING', 'Optional favicon URL', TRUE),
 ('brand.supportEmail', 'support@sopanam.example', 'BRANDING', 'Support email shown to visitors', TRUE),
 ('brand.supportPhone', '+91 90000 00000', 'BRANDING', 'Support phone shown to visitors', TRUE),
 ('pricing.defaultPrice', '500', 'PRICING', 'Default price for a new course (INR)', TRUE),
 ('pricing.defaultAccessDays', '180', 'PRICING', 'Default access duration for a new course (days)', TRUE),
 ('pricing.currency', 'INR', 'PRICING', 'Default currency code', TRUE),
 ('pricing.allowSeparatePurchase', 'true', 'PRICING', 'Explain and enforce separate purchase per course', TRUE),
 ('leaderboard.enabled', 'true', 'FEATURES', 'Show leaderboards to students', TRUE),
 ('ai.tutorEnabled', 'true', 'FEATURES', 'Enable the AI learning assistant for students', TRUE),
 ('maintenance.enabled', 'false', 'SYSTEM', 'When true, students see a maintenance page', TRUE),
 ('maintenance.message', 'We are making a few improvements. Please check back shortly.', 'SYSTEM', 'Maintenance page message', TRUE),
 ('payments.provider', 'dev', 'PAYMENTS', 'Payment gateway: dev, razorpay or cashfree', FALSE),
 ('ai.provider', 'auto', 'AI', 'AI provider: auto, local or openai (any OpenAI-compatible endpoint)', FALSE),
 ('ai.model', 'gpt-4o-mini', 'AI', 'Model name sent to the AI provider', FALSE),
 ('ai.monthlyRequestLimit', '2000', 'AI', 'Maximum AI requests per student per month', FALSE),
 ('email.from', 'Sopanam <no-reply@sopanam.example>', 'EMAIL', 'Sender address for notification emails', FALSE),
 ('sms.senderId', 'SOPANAM', 'SMS', 'Sender ID for SMS notifications', FALSE),
 ('seed.demoData', 'true', 'SYSTEM', 'Seed demo examinations and tests on first start', FALSE);
