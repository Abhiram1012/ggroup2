ALTER TABLE question_images ADD COLUMN association_status VARCHAR(20) NOT NULL DEFAULT 'PENDING';
ALTER TABLE question_images ADD COLUMN error_message VARCHAR(500);
ALTER TABLE question_images ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS uq_question_images_question_id;
CREATE INDEX idx_question_images_question_id_lower ON question_images (lower(question_id));
CREATE INDEX idx_question_images_status ON question_images (association_status);

UPDATE question_images qi
SET association_status = 'LINKED'
WHERE EXISTS (
    SELECT 1 FROM questions q
    WHERE q.deleted_at IS NULL
      AND q.source_ref IS NOT NULL
      AND lower(q.source_ref) = lower(qi.question_id)
);
