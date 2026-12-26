package in.group2.exam.support;

import in.group2.exam.common.Enums.TicketStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, UUID> {
    List<SupportTicket> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<SupportTicket> findAllByOrderByCreatedAtDesc();

    long countByStatus(TicketStatus status);
}
