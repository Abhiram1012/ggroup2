package in.group2.exam.catalog;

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
@Table(name = "mock_tests")
@Getter
@Setter
@NoArgsConstructor
public class MockTest {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "course_id", nullable = false)
    private UUID courseId;

    @Column(name = "test_series_id")
    private UUID testSeriesId;

    @Column(nullable = false, length = 180)
    private String title;

    private String description;

    @Column(name = "duration_minutes", nullable = false)
    private int durationMinutes = 60;

    @Column(name = "question_count", nullable = false)
    private int questionCount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "section_targets", columnDefinition = "jsonb", nullable = false)
    private Map<String, Integer> sectionTargets = new HashMap<>();

    @Column(name = "marks_per_correct", nullable = false, precision = 5, scale = 2)
    private BigDecimal marksPerCorrect = BigDecimal.ONE;

    @Column(name = "negative_marks", nullable = false, precision = 5, scale = 2)
    private BigDecimal negativeMarks = BigDecimal.ZERO;

    @Column(name = "randomize_questions", nullable = false)
    private boolean randomizeQuestions = true;

    @Column(name = "randomize_options", nullable = false)
    private boolean randomizeOptions;

    @Column(name = "max_attempts", nullable = false)
    private int maxAttempts;

    @Column(name = "available_from")
    private Instant availableFrom;

    @Column(name = "available_until")
    private Instant availableUntil;

    @Column(nullable = false)
    private boolean published;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "deleted_at")
    private Instant deletedAt;
}
