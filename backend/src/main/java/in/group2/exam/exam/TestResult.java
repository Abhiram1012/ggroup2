package in.group2.exam.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "test_results")
@Getter
@Setter
@NoArgsConstructor
public class TestResult {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "attempt_id", nullable = false, unique = true)
    private UUID attemptId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "mock_test_id", nullable = false)
    private UUID mockTestId;

    @Column(name = "course_id", nullable = false)
    private UUID courseId;

    @Column(name = "total_questions", nullable = false)
    private int totalQuestions;

    @Column(nullable = false)
    private int attempted;

    @Column(nullable = false)
    private int correct;

    @Column(nullable = false)
    private int incorrect;

    @Column(nullable = false)
    private int unanswered;

    @Column(name = "total_marks", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalMarks;

    @Column(name = "negative_marks", nullable = false, precision = 10, scale = 2)
    private BigDecimal negativeMarks;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal score;

    @Column(name = "max_marks", nullable = false, precision = 10, scale = 2)
    private BigDecimal maxMarks;

    @Column(nullable = false, precision = 6, scale = 2)
    private BigDecimal accuracy;

    @Column(name = "time_taken_seconds", nullable = false)
    private int timeTakenSeconds;

    @Column(name = "avg_time_per_question_ms", nullable = false)
    private long avgTimePerQuestionMs;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "subject_breakdown", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> subjectBreakdown = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "topic_breakdown", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> topicBreakdown = new HashMap<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "time_breakdown", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> timeBreakdown = new HashMap<>();

    @Column(name = "calculated_at", nullable = false)
    private Instant calculatedAt = Instant.now();
}
