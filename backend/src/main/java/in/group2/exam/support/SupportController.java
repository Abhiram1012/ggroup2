package in.group2.exam.support;

import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.common.Enums.TicketStatus;
import in.group2.exam.common.RateLimitService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/support/tickets")
@RequiredArgsConstructor
public class SupportController {
    private final SupportTicketRepository ticketRepository;
    private final RateLimitService rateLimitService;

    public record CreateTicketRequest(
            @NotBlank @Size(max = 160) String subject,
            @Size(max = 40) String category,
            @NotBlank @Size(max = 4000) String message,
            String priority
    ) {
    }

    public record TicketView(UUID id, Integer ticketNumber, UUID userId, String subject, String category, String message,
                             TicketStatus status, String priority, String adminResponse, Instant createdAt, Instant updatedAt) {
        static TicketView from(SupportTicket t) {
            return new TicketView(t.getId(), t.getTicketNumber(), t.getUserId(), t.getSubject(), t.getCategory(), t.getMessage(),
                    t.getStatus(), t.getPriority(), t.getAdminResponse(), t.getCreatedAt(), t.getUpdatedAt());
        }
    }

    @PostMapping
    public TicketView create(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody CreateTicketRequest request) {
        rateLimitService.check("support:" + principal.getId(), 5, Duration.ofHours(1), "You have opened several tickets recently. Please wait before creating another.");
        SupportTicket ticket = new SupportTicket();
        ticket.setUserId(principal.getId());
        ticket.setSubject(request.subject().trim());
        ticket.setCategory(request.category() == null || request.category().isBlank() ? "GENERAL" : request.category().trim().toUpperCase());
        ticket.setMessage(request.message().trim());
        String priority = request.priority() == null ? "NORMAL" : request.priority().trim().toUpperCase();
        ticket.setPriority(List.of("LOW", "NORMAL", "HIGH").contains(priority) ? priority : "NORMAL");
        return TicketView.from(ticketRepository.save(ticket));
    }

    @GetMapping
    public List<TicketView> mine(@AuthenticationPrincipal UserPrincipal principal) {
        return ticketRepository.findByUserIdOrderByCreatedAtDesc(principal.getId()).stream().map(TicketView::from).toList();
    }
}
