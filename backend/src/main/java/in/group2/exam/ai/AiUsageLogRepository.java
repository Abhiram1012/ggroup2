package in.group2.exam.ai;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface AiUsageLogRepository extends JpaRepository<AiUsageLog, Long> {
    long countByCreatedAtAfterAndSuccessTrue(Instant since);

    long countByUserIdAndCreatedAtAfterAndSuccessTrue(java.util.UUID userId, Instant since);

    @Query("select coalesce(sum(l.estimatedCostUsd), 0) from AiUsageLog l where l.createdAt >= :since")
    java.math.BigDecimal sumCostSince(@Param("since") Instant since);

    @Query("select coalesce(sum(l.promptTokens), 0), coalesce(sum(l.completionTokens), 0) from AiUsageLog l where l.createdAt >= :since")
    java.util.List<Object[]> sumTokensSince(@Param("since") Instant since);

    java.util.List<AiUsageLog> findTop50ByOrderByCreatedAtDesc();
}
