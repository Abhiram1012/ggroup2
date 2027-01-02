CREATE TABLE question_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id VARCHAR(120) NOT NULL,
    uploaded_file_id UUID NOT NULL REFERENCES uploaded_files(id) ON DELETE CASCADE,
    image_url VARCHAR(1000) NOT NULL,
    original_name VARCHAR(255),
    content_type VARCHAR(120),
    size_bytes BIGINT NOT NULL DEFAULT 0,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_question_images_question_id ON question_images (lower(question_id));
CREATE INDEX idx_question_images_created_at ON question_images (created_at DESC);
