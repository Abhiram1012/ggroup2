package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubjectRepository extends JpaRepository<Subject, UUID> {
    List<Subject> findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(UUID courseId);

    Optional<Subject> findByIdAndDeletedAtIsNull(UUID id);

    List<Subject> findByCourseIdInAndDeletedAtIsNull(java.util.Collection<UUID> courseIds);
}
