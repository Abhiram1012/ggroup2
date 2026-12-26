package in.group2.exam.exam;

import in.group2.exam.common.Enums.TimeEvent;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "question_time_logs")
@Getter
@Setter
@NoArgsConstructor
public class QuestionTimeLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "attempt_id", nullable = false)
    private UUID attemptId;

    @Column(name = "question_id", nullable = false)
    private UUID questionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 20)
    private TimeEvent eventType;

    @Column(name = "delta_ms", nullable = false)
    private long deltaMs;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt = Instant.now();
}
