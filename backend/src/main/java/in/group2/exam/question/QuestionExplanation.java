package in.group2.exam.question;

import in.group2.exam.common.Enums.ExplanationKind;
import in.group2.exam.common.Enums.ReviewStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "question_explanations")
@Getter
@Setter
@NoArgsConstructor
public class QuestionExplanation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "question_id", nullable = false)
    private UUID questionId;

    @Column(nullable = false, length = 5)
    private String language;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ExplanationKind kind = ExplanationKind.AI;

    @Column(nullable = false)
    private String body;

    @Column(length = 60)
    private String provider;

    @Column(length = 80)
    private String model;

    @Column(name = "ai_generated", nullable = false)
    private boolean aiGenerated;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ReviewStatus status = ReviewStatus.APPROVED;

    @Column(name = "generated_by")
    private UUID generatedBy;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
