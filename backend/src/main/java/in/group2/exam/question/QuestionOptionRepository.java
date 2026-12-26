package in.group2.exam.question;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface QuestionOptionRepository extends JpaRepository<QuestionOption, Long> {
    void deleteByQuestionId(UUID questionId);
}
