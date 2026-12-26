package in.group2.exam.exam;

import in.group2.exam.common.Enums.AttemptStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TestAttemptRepository extends JpaRepository<TestAttempt, UUID> {
    Optional<TestAttempt> findByIdAndUserId(UUID id, UUID userId);

    Optional<TestAttempt> findByUserIdAndMockTestIdAndStatus(UUID userId, UUID mockTestId, AttemptStatus status);

    List<TestAttempt> findByUserIdAndStatusOrderByStartedAtDesc(UUID userId, AttemptStatus status);

    List<TestAttempt> findByUserIdOrderByStartedAtDesc(UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from TestAttempt a where a.id = :id")
    Optional<TestAttempt> findByIdForUpdate(@Param("id") UUID id);

    long countByUserIdAndMockTestIdAndStatusIn(UUID userId, UUID mockTestId, Collection<AttemptStatus> statuses);

    long countByUserIdAndStatusIn(UUID userId, Collection<AttemptStatus> statuses);

    long countByUserId(UUID userId);

    long countByStatus(AttemptStatus status);

    long countByStartedAtAfter(Instant since);

    List<TestAttempt> findByStatusAndDeadlineAtBefore(AttemptStatus status, Instant before);
}
