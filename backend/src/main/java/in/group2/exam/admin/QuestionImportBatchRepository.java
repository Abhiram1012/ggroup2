package in.group2.exam.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QuestionImportBatchRepository extends JpaRepository<QuestionImportBatch, UUID> {
    List<QuestionImportBatch> findTop30ByOrderByCreatedAtDesc();
}
