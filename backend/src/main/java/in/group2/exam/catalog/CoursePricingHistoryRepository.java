package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CoursePricingHistoryRepository extends JpaRepository<CoursePricingHistory, Long> {
    List<CoursePricingHistory> findByCourseIdOrderByEffectiveFromDesc(UUID courseId);
}
