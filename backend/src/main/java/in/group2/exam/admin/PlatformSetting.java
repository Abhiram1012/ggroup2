package in.group2.exam.admin;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "platform_settings")
@Getter
@Setter
@NoArgsConstructor
public class PlatformSetting {
    @Id
    @Column(name = "key", length = 100)
    private String key;

    @Column(nullable = false)
    private String value;

    @Column(nullable = false, length = 40)
    private String category = "GENERAL";

    @Column(length = 300)
    private String description;

    @Column(name = "is_public", nullable = false)
    private boolean publicSetting;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
