package in.group2.exam.notification;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AnnouncementRepository extends JpaRepository<Announcement, UUID> {
    List<Announcement> findByActiveTrueAndPublishedAtIsNotNullOrderByPublishedAtDesc();

    List<Announcement> findAllByOrderByCreatedAtDesc();
}
