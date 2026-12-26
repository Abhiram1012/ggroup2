package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MockTestRepository extends JpaRepository<MockTest, UUID> {
    Optional<MockTest> findByIdAndDeletedAtIsNull(UUID id);

    List<MockTest> findByCourseIdAndDeletedAtIsNullOrderByCreatedAtAsc(UUID courseId);

    List<MockTest> findByCourseIdAndPublishedTrueAndDeletedAtIsNullOrderByCreatedAtAsc(UUID courseId);

    List<MockTest> findByCourseIdInAndPublishedTrueAndDeletedAtIsNullOrderByCreatedAtAsc(java.util.Collection<UUID> courseIds);

    @Query("select count(m) from MockTest m where m.deletedAt is null")
    long countActive();

    @Query("select count(m) from MockTest m where m.published = true and m.deletedAt is null")
    long countPublished();

    @Query("select m from MockTest m where m.deletedAt is null and (:courseId is null or m.courseId = :courseId) order by m.createdAt desc")
    List<MockTest> findForAdmin(@Param("courseId") UUID courseId);

    long countByCourseIdAndDeletedAtIsNull(UUID courseId);

    List<MockTest> findByTestSeriesIdAndDeletedAtIsNull(UUID testSeriesId);
}
