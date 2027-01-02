package in.group2.exam.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionImageRepository extends JpaRepository<QuestionImage, UUID> {
    List<QuestionImage> findAllByOrderByCreatedAtDesc();

    Optional<QuestionImage> findByQuestionIdIgnoreCase(String questionId);

    boolean existsByQuestionIdIgnoreCase(String questionId);

    boolean existsByQuestionIdIgnoreCaseAndIdNot(String questionId, UUID id);
}
