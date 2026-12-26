package in.group2.exam.exam;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface BookmarkRepository extends JpaRepository<Bookmark, Bookmark.PK> {
    List<Bookmark> findByUserIdOrderByCreatedAtDesc(UUID userId);

    boolean existsByUserIdAndQuestionId(UUID userId, UUID questionId);

    long deleteByUserIdAndQuestionId(UUID userId, UUID questionId);

    long countByUserId(UUID userId);

    void deleteByQuestionId(UUID questionId);
}
