package in.group2.exam.catalog;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "course_pricing_history")
@Getter
@Setter
@NoArgsConstructor
public class CoursePricingHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "course_id", nullable = false)
    private UUID courseId;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    @Column(name = "access_days", nullable = false)
    private int accessDays;

    @Column(name = "lifetime_access", nullable = false)
    private boolean lifetimeAccess;

    @Column(name = "changed_by")
    private UUID changedBy;

    private String note;

    @Column(name = "effective_from", nullable = false)
    private Instant effectiveFrom = Instant.now();

    @Column(name = "effective_to")
    private Instant effectiveTo;
}
