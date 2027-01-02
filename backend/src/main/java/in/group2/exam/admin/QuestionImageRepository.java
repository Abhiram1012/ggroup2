package in.group2.exam.admin;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionImageRepository extends JpaRepository<QuestionImage, UUID> {
    List<QuestionImage> findAllByOrderByCreatedAtDesc();

    List<QuestionImage> findByQuestionIdIgnoreCaseOrderBySortOrderAscCreatedAtAsc(String questionId);

    Optional<QuestionImage> findByQuestionIdIgnoreCase(String questionId);

    Optional<QuestionImage> findByUploadedFileId(UUID uploadedFileId);

    boolean existsByQuestionIdIgnoreCase(String questionId);

    boolean existsByQuestionIdIgnoreCaseAndIdNot(String questionId, UUID id);

    long countByAssociationStatus(String associationStatus);

    @Query("select qi from QuestionImage qi where (:q = '' or lower(qi.questionId) like :q or lower(coalesce(qi.originalName, '')) like :q) " +
            "and (:status = '' or qi.associationStatus = :status)")
    Page<QuestionImage> search(@Param("q") String q, @Param("status") String status, Pageable pageable);
}
