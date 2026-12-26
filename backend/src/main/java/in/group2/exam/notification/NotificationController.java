package in.group2.exam.notification;

import in.group2.exam.auth.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {
    private final NotificationService notificationService;

    @GetMapping
    public Map<String, Object> list(@AuthenticationPrincipal UserPrincipal principal) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("items", notificationService.recent(principal.getId()));
        response.put("unread", notificationService.unreadCount(principal.getId()));
        return response;
    }

    @PostMapping("/{id}/read")
    public Map<String, Object> markRead(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID id) {
        notificationService.markRead(principal.getId(), id);
        return Map.of("unread", notificationService.unreadCount(principal.getId()));
    }

    @PostMapping("/read-all")
    public Map<String, Object> markAllRead(@AuthenticationPrincipal UserPrincipal principal) {
        notificationService.markRead(principal.getId(), null);
        return Map.of("unread", 0);
    }
}
