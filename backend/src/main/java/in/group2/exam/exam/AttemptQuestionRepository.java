package in.group2.exam.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AttemptQuestionRepository extends JpaRepository<AttemptQuestion, Long> {
    List<AttemptQuestion> findByAttemptIdOrderByDisplayOrderAsc(UUID attemptId);

    Optional<AttemptQuestion> findByAttemptIdAndQuestionId(UUID attemptId, UUID questionId);

    long countByQuestionId(UUID questionId);
}
