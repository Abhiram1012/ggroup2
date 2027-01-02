package in.group2.exam.question;

import in.group2.exam.common.Enums.QuestionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionRepository extends JpaRepository<Question, UUID>, JpaSpecificationExecutor<Question> {
    Optional<Question> findByIdAndDeletedAtIsNull(UUID id);

    List<Question> findByIdInAndDeletedAtIsNull(Collection<UUID> ids);

    List<Question> findBySubjectIdInAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(Collection<UUID> subjectIds, QuestionStatus status);

    List<Question> findBySubjectIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID subjectId);

    List<Question> findByQuestionGroupIdAndDeletedAtIsNull(UUID questionGroupId);

    List<Question> findByQuestionGroupIdInAndDeletedAtIsNull(Collection<UUID> questionGroupIds);

    List<Question> findBySourceRefStartingWithAndDeletedAtIsNull(String sourceRef);

    List<Question> findBySourceRefIgnoreCaseAndDeletedAtIsNull(String sourceRef);

    boolean existsBySourceRefIgnoreCase(String sourceRef);

    @Query("select q from Question q join q.options o where q.deletedAt is null and q.contentHash = :hash and o.correct = true group by q.id")
    List<Question> findByContentHashWithCorrectOptions(@Param("hash") String hash);

    Optional<Question> findFirstByContentHashAndDeletedAtIsNullOrderByCreatedAtAsc(String contentHash);

    boolean existsByContentHashAndDeletedAtIsNull(String contentHash);

    boolean existsByContentHashAndDeletedAtIsNullAndIdNot(String contentHash, UUID id);

    long countByContentHashAndDeletedAtIsNull(String contentHash);

    long countByTopicIdAndDeletedAtIsNull(UUID topicId);

    @Query("select count(q) from Question q where q.deletedAt is null")
    long countActive();

    @Query("select count(q) from Question q where q.deletedAt is null and q.status = :status")
    long countByStatusActive(@Param("status") QuestionStatus status);

    @Query("select count(q) from Question q where q.deletedAt is null and q.createdAt >= :since")
    long countCreatedSince(@Param("since") Instant since);

    long countBySubjectIdAndDeletedAtIsNull(UUID subjectId);

    long countBySubjectIdInAndDeletedAtIsNull(Collection<UUID> subjectIds);

    @Query("select q.subjectId, count(q) from Question q where q.deletedAt is null and q.subjectId in :subjectIds group by q.subjectId")
    List<Object[]> countGroupedBySubject(@Param("subjectIds") Collection<UUID> subjectIds);
}
