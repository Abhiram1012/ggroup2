package in.group2.exam.exam;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TestResultRepository extends JpaRepository<TestResult, UUID> {
    Optional<TestResult> findByAttemptId(UUID attemptId);

    Optional<TestResult> findByAttemptIdAndUserId(UUID attemptId, UUID userId);

    List<TestResult> findByUserIdOrderByCalculatedAtDesc(UUID userId);

    List<TestResult> findTop5ByUserIdOrderByCalculatedAtDesc(UUID userId);

    long countByUserId(UUID userId);

    @Query("select distinct r.courseId from TestResult r where r.userId = :userId")
    List<UUID> findCourseIdsByUserId(@Param("userId") UUID userId);

    @Query("select count(r) from TestResult r where r.calculatedAt >= :since")
    long countSince(@Param("since") java.time.Instant since);

    @Query(value = "select count(*) from test_results r where r.mock_test_id = :mockTestId and (r.score > :score or (r.score = :score and r.accuracy > :accuracy) or (r.score = :score and r.accuracy = :accuracy and r.time_taken_seconds < :time))", nativeQuery = true)
    long countBetterThan(@Param("mockTestId") UUID mockTestId, @Param("score") java.math.BigDecimal score, @Param("accuracy") java.math.BigDecimal accuracy, @Param("time") int time);
}
