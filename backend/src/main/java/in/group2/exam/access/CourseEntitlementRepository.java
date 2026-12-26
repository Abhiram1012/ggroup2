package in.group2.exam.access;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CourseEntitlementRepository extends JpaRepository<CourseEntitlement, UUID> {
    Optional<CourseEntitlement> findByUserIdAndCourseId(UUID userId, UUID courseId);

    List<CourseEntitlement> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<CourseEntitlement> findByUserIdAndActiveTrue(UUID userId);

    @Query("select e from CourseEntitlement e where e.active = true and e.revokedAt is null and e.expiresAt is not null and e.expiresAt between :from and :to")
    List<CourseEntitlement> findExpiringBetween(@Param("from") Instant from, @Param("to") Instant to);

    long countByActiveTrue();

    List<CourseEntitlement> findByCourseIdAndActiveTrue(UUID courseId);
}
