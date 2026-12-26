package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TopicRepository extends JpaRepository<Topic, UUID> {
    List<Topic> findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(UUID subjectId);

    List<Topic> findBySubjectIdInAndDeletedAtIsNull(java.util.Collection<UUID> subjectIds);

    Optional<Topic> findByIdAndDeletedAtIsNull(UUID id);
}
