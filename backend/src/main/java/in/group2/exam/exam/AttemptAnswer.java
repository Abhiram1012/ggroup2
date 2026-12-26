package in.group2.exam.exam;

import in.group2.exam.common.Enums.AnswerStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "attempt_answers")
@Getter
@Setter
@NoArgsConstructor
public class AttemptAnswer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "attempt_id", nullable = false)
    private UUID attemptId;

    @Column(name = "question_id", nullable = false)
    private UUID questionId;

    @Column(name = "selected_option_key", length = 2)
    private String selectedOptionKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 25)
    private AnswerStatus status = AnswerStatus.NOT_VISITED;

    @Column(name = "time_spent_ms", nullable = false)
    private long timeSpentMs;

    @Column(name = "visit_count", nullable = false)
    private int visitCount;

    @Column(name = "first_viewed_at")
    private Instant firstViewedAt;

    @Column(name = "last_viewed_at")
    private Instant lastViewedAt;

    @Column(name = "answered_at")
    private Instant answeredAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
