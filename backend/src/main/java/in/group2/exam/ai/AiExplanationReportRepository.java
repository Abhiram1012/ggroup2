package in.group2.exam.ai;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AiExplanationReportRepository extends JpaRepository<AiExplanationReport, UUID> {
    List<AiExplanationReport> findAllByOrderByCreatedAtDesc();

    long countByStatus(String status);
}
