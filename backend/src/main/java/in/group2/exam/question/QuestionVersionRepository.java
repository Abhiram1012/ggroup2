package in.group2.exam.question;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QuestionVersionRepository extends JpaRepository<QuestionVersion, Long> {
    List<QuestionVersion> findByQuestionIdOrderByVersionNoDesc(UUID questionId);
}
