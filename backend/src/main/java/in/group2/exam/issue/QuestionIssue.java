package in.group2.exam.issue;

import in.group2.exam.common.Enums.IssueCategory;
import in.group2.exam.common.Enums.IssueStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "question_issues")
@Getter
@Setter
@NoArgsConstructor
public class QuestionIssue {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "reference_id", nullable = false, unique = true, length = 40)
    private String referenceId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "attempt_id")
    private UUID attemptId;

    @Column(name = "mock_test_id")
    private UUID mockTestId;

    @Column(name = "course_id")
    private UUID courseId;

    @Column(name = "question_id", nullable = false)
    private UUID questionId;

    @Column(name = "mock_test_number", nullable = false, length = 120)
    private String mockTestNumber;

    @Column(name = "question_ref", nullable = false, length = 300)
    private String questionRef;

    @Enumerated(EnumType.STRING)
    @Column(name = "issue_category", nullable = false, length = 40)
    private IssueCategory issueCategory;

    @Column(nullable = false, columnDefinition = "text")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IssueStatus status = IssueStatus.OPEN;

    @Column(name = "resolution_note", columnDefinition = "text")
    private String resolutionNote;

    @Column(name = "resolved_by")
    private UUID resolvedBy;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
