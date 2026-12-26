package in.group2.exam.notification;

import in.group2.exam.common.Enums.AudienceType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "announcements")
@Getter
@Setter
@NoArgsConstructor
public class Announcement {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(nullable = false)
    private String body;

    @Enumerated(EnumType.STRING)
    @Column(name = "audience_type", nullable = false, length = 10)
    private AudienceType audienceType = AudienceType.ALL;

    @Column(name = "course_id")
    private UUID courseId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "user_ids", columnDefinition = "jsonb")
    private List<UUID> userIds;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
