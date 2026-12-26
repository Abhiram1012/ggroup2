package in.group2.exam.admin;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {
    @Query("select a from AdminAuditLog a where (:entityType is null or a.entityType = :entityType) order by a.createdAt desc")
    Page<AdminAuditLog> search(@Param("entityType") String entityType, Pageable pageable);
}
