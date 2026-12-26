package in.group2.exam.notification;

import in.group2.exam.common.ApiException;
import in.group2.exam.access.CourseEntitlementRepository;
import in.group2.exam.auth.User;
import in.group2.exam.auth.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private final NotificationRepository notificationRepository;
    private final AnnouncementRepository announcementRepository;
    private final UserRepository userRepository;
    private final MessagingService messagingService;
    private final CourseEntitlementRepository entitlementRepository;

    @Transactional
    public Notification create(UUID userId, String title, String message, String type, String link) {
        return notificationRepository.save(new Notification(userId, title, message, type, link));
    }

    @Transactional
    public void createAndEmail(UUID userId, String title, String message, String type, String link, boolean email) {
        create(userId, title, message, type, link);
        if (email) {
            userRepository.findById(userId).ifPresent(user -> messagingService.sendEmail(user.getEmail(), title, message + "\n\nOpen Group2: " + link));
        }
    }

    public List<Notification> recent(UUID userId) {
        return notificationRepository.findTop30ByUserIdOrderByCreatedAtDesc(userId);
    }

    public long unreadCount(UUID userId) {
        return notificationRepository.countByUserIdAndReadAtIsNull(userId);
    }

    @Transactional
    public void markRead(UUID userId, UUID id) {
        if (id != null) {
            Notification n = notificationRepository.findById(id).orElseThrow(() -> ApiException.notFound("NOTIFICATION_NOT_FOUND", "Notification not found."));
            if (!n.getUserId().equals(userId)) throw ApiException.notFound("NOTIFICATION_NOT_FOUND", "Notification not found.");
        }
        notificationRepository.markRead(userId, id, Instant.now());
    }

    public List<Announcement> activeAnnouncements() {
        return announcementRepository.findByActiveTrueAndPublishedAtIsNotNullOrderByPublishedAtDesc();
    }

    @Transactional
    public int publishAnnouncement(Announcement announcement) {
        List<User> recipients = new ArrayList<>();
        switch (announcement.getAudienceType()) {
            case ALL -> recipients = userRepository.findAllActiveStudents();
            case COURSE -> {
                if (announcement.getCourseId() != null) {
                    for (var entitlement : entitlementRepository.findByCourseIdAndActiveTrue(announcement.getCourseId())) {
                        userRepository.findByIdAndDeletedAtIsNull(entitlement.getUserId()).ifPresent(recipients::add);
                    }
                }
            }
            case USERS -> {
                if (announcement.getUserIds() != null) {
                    for (UUID id : announcement.getUserIds()) {
                        userRepository.findByIdAndDeletedAtIsNull(id).ifPresent(recipients::add);
                    }
                }
            }
        }
        announcement.setPublishedAt(Instant.now());
        announcementRepository.save(announcement);
        int sent = 0;
        for (User user : recipients) {
            if (user.hasRole("STUDENT")) {
                create(user.getId(), announcement.getTitle(), announcement.getBody(), "ANNOUNCEMENT", "/app");
                sent++;
            }
        }
        return sent;
    }
}
