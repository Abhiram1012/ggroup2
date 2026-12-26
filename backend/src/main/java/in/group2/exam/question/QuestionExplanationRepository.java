package in.group2.exam.question;

import in.group2.exam.common.Enums.ReviewStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionExplanationRepository extends JpaRepository<QuestionExplanation, UUID> {
    Optional<QuestionExplanation> findByQuestionIdAndLanguage(UUID questionId, String language);

    List<QuestionExplanation> findByQuestionId(UUID questionId);

    List<QuestionExplanation> findByStatusOrderByUpdatedAtDesc(ReviewStatus status);

    List<QuestionExplanation> findAllByOrderByUpdatedAtDesc();

    long countByAiGeneratedTrue();
}
