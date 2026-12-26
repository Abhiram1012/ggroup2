package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TestSeriesRepository extends JpaRepository<TestSeries, UUID> {
    List<TestSeries> findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(UUID courseId);

    List<TestSeries> findByCourseIdAndPublishedTrueAndDeletedAtIsNullOrderBySortOrderAsc(UUID courseId);

    Optional<TestSeries> findByIdAndDeletedAtIsNull(UUID id);
}
