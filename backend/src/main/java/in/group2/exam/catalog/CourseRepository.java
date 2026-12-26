package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CourseRepository extends JpaRepository<Course, UUID> {
    Optional<Course> findBySlugAndDeletedAtIsNull(String slug);

    Optional<Course> findByIdAndDeletedAtIsNull(UUID id);

    Optional<Course> findByCodeIgnoreCase(String code);

    List<Course> findByPublishedTrueAndDeletedAtIsNullOrderBySortOrderAscNameAsc();

    List<Course> findByExaminationIdAndPublishedTrueAndDeletedAtIsNullOrderBySortOrderAsc(UUID examinationId);

    List<Course> findByDeletedAtIsNullOrderBySortOrderAsc();

    List<Course> findByIdInAndDeletedAtIsNull(java.util.Collection<UUID> ids);

    @Query("select count(c) from Course c where c.deletedAt is null")
    long countActive();

    @Query("select c from Course c where c.deletedAt is null and (:examId is null or c.examinationId = :examId) order by c.sortOrder asc, c.name asc")
    List<Course> findForAdmin(@Param("examId") UUID examId);

    boolean existsBySlug(String slug);
}
