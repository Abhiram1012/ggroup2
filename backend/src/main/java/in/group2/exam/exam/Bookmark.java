package in.group2.exam.exam;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "bookmarks")
@IdClass(Bookmark.PK.class)
@Getter
@Setter
@NoArgsConstructor
public class Bookmark {
    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Id
    @Column(name = "question_id", nullable = false)
    private UUID questionId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Bookmark(UUID userId, UUID questionId) {
        this.userId = userId;
        this.questionId = questionId;
    }

    public static class PK implements Serializable {
        private UUID userId;
        private UUID questionId;

        public PK() {
        }

        public PK(UUID userId, UUID questionId) {
            this.userId = userId;
            this.questionId = questionId;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof PK pk)) return false;
            return Objects.equals(userId, pk.userId) && Objects.equals(questionId, pk.questionId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, questionId);
        }
    }
}
