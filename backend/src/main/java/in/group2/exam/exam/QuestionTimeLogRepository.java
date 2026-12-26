package in.group2.exam.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QuestionTimeLogRepository extends JpaRepository<QuestionTimeLog, Long> {
    List<QuestionTimeLog> findByAttemptIdOrderByOccurredAtAsc(UUID attemptId);
}
