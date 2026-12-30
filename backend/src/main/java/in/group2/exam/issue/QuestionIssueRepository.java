package in.group2.exam.issue;

import in.group2.exam.common.Enums.IssueStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionIssueRepository extends JpaRepository<QuestionIssue, UUID>, JpaSpecificationExecutor<QuestionIssue> {
    List<QuestionIssue> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<QuestionIssue> findByIdAndUserId(UUID id, UUID userId);

    boolean existsByUserIdAndQuestionIdAndIssueCategoryAndStatusIn(UUID userId, UUID questionId, in.group2.exam.common.Enums.IssueCategory category, Collection<IssueStatus> statuses);

    Optional<QuestionIssue> findFirstByUserIdAndQuestionIdAndIssueCategoryAndStatusInOrderByCreatedAtDesc(
            UUID userId, UUID questionId, in.group2.exam.common.Enums.IssueCategory category, Collection<IssueStatus> statuses);

    boolean existsByReferenceId(String referenceId);

    long countByStatus(IssueStatus status);
}
