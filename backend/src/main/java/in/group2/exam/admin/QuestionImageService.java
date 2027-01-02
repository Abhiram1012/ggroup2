package in.group2.exam.admin;

import in.group2.exam.admin.AdminDtos.QuestionImagePageView;
import in.group2.exam.admin.AdminDtos.QuestionImageView;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.common.ApiException;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class QuestionImageService {
    private final QuestionImageRepository questionImageRepository;
    private final QuestionRepository questionRepository;
    private final UploadedFileRepository uploadedFileRepository;
    private final StorageService storageService;
    private final AuditService auditService;

    private static final List<String> ALLOWED_TYPES = List.of("image/png", "image/jpeg", "image/webp", "image/gif");
    private static final List<String> STATUSES = List.of("PENDING", "LINKED", "ERROR");
    private static final long MAX_BYTES = 5L * 1024 * 1024;

    public QuestionImagePageView list(String query, String status, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        String q = query == null || query.isBlank() ? "" : "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
        String st = status == null || status.isBlank() ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!st.isEmpty() && !STATUSES.contains(st)) st = "";
        Page<QuestionImage> result = questionImageRepository.search(q, st,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("sortOrder"))));
        List<QuestionImageView> items = result.getContent().stream().map(QuestionImageService::view).toList();
        return new QuestionImagePageView(items, questionImageRepository.count(), result.getNumber(), result.getSize(), result.getTotalPages(),
                questionImageRepository.countByAssociationStatus("LINKED"),
                questionImageRepository.countByAssociationStatus("PENDING"),
                questionImageRepository.countByAssociationStatus("ERROR"));
    }

    private static QuestionImageView view(QuestionImage image) {
        return new QuestionImageView(image.getId(), image.getQuestionId(), image.getImageUrl(), image.getOriginalName(),
                image.getContentType(), image.getSizeBytes(), image.getAssociationStatus(), image.getErrorMessage(),
                image.getSortOrder(), image.getCreatedAt(), image.getUpdatedAt());
    }

    private static void validateFile(String contentType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("EMPTY_FILE", "Choose an image to upload.");
        if (bytes.length > MAX_BYTES) throw ApiException.badRequest("IMAGE_TOO_LARGE", "Question image must be 5 MB or smaller.");
        String type = contentType == null ? "" : contentType.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_TYPES.contains(type)) {
            throw ApiException.badRequest("INVALID_IMAGE_TYPE", "Upload a PNG, JPG, WEBP or GIF image.");
        }
    }

    /**
     * Question ID is entered manually by the admin. It is never derived from the file name.
     * It is optional at upload time: an image without an ID stays PENDING until the admin edits it.
     */
    private static String normalizeQuestionId(String provided) {
        String id = provided == null ? "" : provided.trim();
        if (id.isEmpty()) return "";
        if (id.length() > 120) throw ApiException.badRequest("QUESTION_ID_TOO_LONG", "Question ID must be 120 characters or less.");
        if (!id.matches("[A-Za-z0-9][A-Za-z0-9._-]*")) {
            throw ApiException.badRequest("INVALID_QUESTION_ID", "Question ID can use letters, numbers, dots, hyphens and underscores only.");
        }
        return id;
    }

    private static String imageUrl(String baseUrl, UUID fileId) {
        String base = baseUrl == null ? "" : baseUrl.trim();
        while (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        return base + "/api/public/questions/image/" + fileId;
    }

    private static String safeName(String originalName) {
        String name = originalName == null ? "" : originalName.trim();
        if (name.isEmpty()) return "image.png";
        return name.length() > 255 ? name.substring(name.length() - 255) : name;
    }

    private static String truncate(String value) {
        if (value == null) return null;
        return value.length() > 500 ? value.substring(0, 500) : value;
    }

    private static Map<String, Object> details(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) map.put(String.valueOf(pairs[i]), pairs[i + 1]);
        return map;
    }

    private boolean questionExists(String questionId) {
        if (questionId == null || questionId.isBlank()) return false;
        return !questionRepository.findBySourceRefIgnoreCaseAndDeletedAtIsNull(questionId).isEmpty();
    }

    @Transactional
    public QuestionImageView upload(UserPrincipal actor, String originalName, String contentType, byte[] bytes, String baseUrl, String questionId) {
        validateFile(contentType, bytes);
        String resolvedQuestionId = normalizeQuestionId(questionId);
        String safeOriginal = safeName(originalName);
        String type = contentType.trim().toLowerCase(Locale.ROOT);
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMAGE", safeOriginal, type, bytes);
        Instant now = Instant.now();
        boolean exists = !resolvedQuestionId.isEmpty() && questionExists(resolvedQuestionId);
        QuestionImage image = new QuestionImage();
        image.setQuestionId(resolvedQuestionId);
        image.setUploadedFileId(stored.getId());
        image.setImageUrl(imageUrl(baseUrl, stored.getId()));
        image.setOriginalName(safeOriginal);
        image.setContentType(type);
        image.setSizeBytes(bytes.length);
        image.setAssociationStatus(exists ? "LINKED" : "PENDING");
        image.setCreatedBy(actor.getId());
        image.setUpdatedBy(actor.getId());
        image.setCreatedAt(now);
        image.setUpdatedAt(now);
        questionImageRepository.save(image);
        if (exists) {
            try {
                linkImageToQuestion(image);
            } catch (Exception ex) {
                log.warn("Could not link uploaded image {} to question {}: {}", image.getId(), resolvedQuestionId, ex.getMessage());
                image.setAssociationStatus("ERROR");
                image.setErrorMessage(truncate("Could not associate image with the question: " + ex.getMessage()));
                image.setUpdatedAt(Instant.now());
                questionImageRepository.save(image);
            }
        }
        auditService.log(actor.getId(), actor.getEmail(), "UPLOAD_QUESTION_IMAGE", "QUESTION_IMAGE", image.getId().toString(),
                details("questionId", resolvedQuestionId, "imageUrl", image.getImageUrl(), "sizeBytes", bytes.length, "status", image.getAssociationStatus()));
        return view(image);
    }

    @Transactional
    public QuestionImageView replace(UserPrincipal actor, UUID id, String originalName, String contentType, byte[] bytes, String baseUrl, String questionId) {
        QuestionImage image = questionImageRepository.findById(id).orElseThrow(() -> ApiException.notFound("QUESTION_IMAGE_NOT_FOUND", "Question image not found."));
        String oldQuestionId = image.getQuestionId();
        String oldUrl = image.getImageUrl();
        UUID oldFileId = image.getUploadedFileId();
        boolean newFile = bytes != null && bytes.length > 0;
        if (newFile) validateFile(contentType, bytes);
        String normalized = normalizeQuestionId(questionId);
        String newQuestionId = normalized.isEmpty() ? oldQuestionId : normalized;

        if (newFile) {
            String safeOriginal = safeName(originalName);
            String type = contentType.trim().toLowerCase(Locale.ROOT);
            UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMAGE", safeOriginal, type, bytes);
            image.setUploadedFileId(stored.getId());
            image.setImageUrl(imageUrl(baseUrl, stored.getId()));
            image.setOriginalName(safeOriginal);
            image.setContentType(type);
            image.setSizeBytes(bytes.length);
        }

        boolean exists = questionExists(newQuestionId);
        image.setQuestionId(newQuestionId);
        image.setAssociationStatus(exists ? "LINKED" : "PENDING");
        image.setErrorMessage(null);
        image.setUpdatedBy(actor.getId());
        image.setUpdatedAt(Instant.now());
        questionImageRepository.save(image);

        if (!oldQuestionId.equalsIgnoreCase(newQuestionId)) {
            refreshQuestionAfterRemoval(oldQuestionId, oldUrl);
            if (exists) {
                try {
                    linkImageToQuestion(image);
                } catch (Exception ex) {
                    log.warn("Could not link updated image {} to question {}: {}", image.getId(), newQuestionId, ex.getMessage());
                    image.setAssociationStatus("ERROR");
                    image.setErrorMessage(truncate("Could not associate image with the question: " + ex.getMessage()));
                    questionImageRepository.save(image);
                }
            }
        } else if (exists) {
            try {
                updateQuestionsAfterChange(newQuestionId, oldUrl, image.getImageUrl());
            } catch (Exception ex) {
                log.warn("Could not update question {} image {}: {}", newQuestionId, image.getId(), ex.getMessage());
                image.setAssociationStatus("ERROR");
                image.setErrorMessage(truncate("Could not update the question image: " + ex.getMessage()));
                questionImageRepository.save(image);
            }
        }

        if (newFile && oldFileId != null && !oldFileId.equals(image.getUploadedFileId())) cleanupFile(oldFileId);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE_QUESTION_IMAGE", "QUESTION_IMAGE", image.getId().toString(),
                details("questionId", newQuestionId, "imageUrl", image.getImageUrl(), "status", image.getAssociationStatus()));
        return view(image);
    }

    @Transactional
    public void delete(UserPrincipal actor, UUID id) {
        QuestionImage image = questionImageRepository.findById(id).orElseThrow(() -> ApiException.notFound("QUESTION_IMAGE_NOT_FOUND", "Question image not found."));
        UUID fileId = image.getUploadedFileId();
        String questionId = image.getQuestionId();
        String removedUrl = image.getImageUrl();
        questionImageRepository.delete(image);
        questionImageRepository.flush();
        refreshQuestionAfterRemoval(questionId, removedUrl);
        cleanupFile(fileId);
        auditService.log(actor.getId(), actor.getEmail(), "DELETE_QUESTION_IMAGE", "QUESTION_IMAGE", id.toString(), details("questionId", questionId));
    }

    /**
     * Called when a question is created or updated. Registered images for the question ID become LINKED.
     * An explicit question image URL (for example from JSON) wins; otherwise the first registered image is used.
     */
    @Transactional
    public void linkRegisteredImages(Question question) {
        if (question == null || question.getSourceRef() == null || question.getSourceRef().isBlank()) return;
        String questionId = question.getSourceRef().trim();
        List<QuestionImage> images = questionImageRepository.findByQuestionIdIgnoreCaseOrderBySortOrderAscCreatedAtAsc(questionId);
        if (images.isEmpty()) return;
        Instant now = Instant.now();
        for (QuestionImage image : images) {
            if (!"LINKED".equals(image.getAssociationStatus())) {
                image.setAssociationStatus("LINKED");
                image.setErrorMessage(null);
                image.setUpdatedAt(now);
                questionImageRepository.save(image);
            }
        }
        String current = question.getQuestionImageUrl();
        if (current == null || current.isBlank()) {
            String first = images.get(0).getImageUrl();
            if (first != null && !first.isBlank()) {
                question.setQuestionImageUrl(first);
                questionRepository.save(question);
            }
        }
    }

    /** When no active question uses this question ID, linked images go back to PENDING. Images are never deleted. */
    @Transactional
    public void markPendingForDeletedQuestion(String questionId) {
        if (questionId == null || questionId.isBlank()) return;
        String id = questionId.trim();
        if (!questionRepository.findBySourceRefIgnoreCaseAndDeletedAtIsNull(id).isEmpty()) return;
        Instant now = Instant.now();
        for (QuestionImage image : questionImageRepository.findByQuestionIdIgnoreCaseOrderBySortOrderAscCreatedAtAsc(id)) {
            if ("LINKED".equals(image.getAssociationStatus())) {
                image.setAssociationStatus("PENDING");
                image.setErrorMessage(null);
                image.setUpdatedAt(now);
                questionImageRepository.save(image);
            }
        }
    }

    private void linkImageToQuestion(QuestionImage image) {
        List<Question> questions = questionRepository.findBySourceRefIgnoreCaseAndDeletedAtIsNull(image.getQuestionId());
        for (Question q : questions) {
            String current = q.getQuestionImageUrl();
            if (current == null || current.isBlank()) {
                q.setQuestionImageUrl(image.getImageUrl());
                questionRepository.save(q);
            }
        }
    }

    private void updateQuestionsAfterChange(String questionId, String oldUrl, String newUrl) {
        for (Question q : questionRepository.findBySourceRefIgnoreCaseAndDeletedAtIsNull(questionId)) {
            String current = q.getQuestionImageUrl();
            if (current == null || current.isBlank() || (oldUrl != null && oldUrl.equals(current))) {
                q.setQuestionImageUrl(newUrl);
                questionRepository.save(q);
            }
        }
    }

    private void refreshQuestionAfterRemoval(String questionId, String removedUrl) {
        if (questionId == null || questionId.isBlank() || removedUrl == null) return;
        List<QuestionImage> remaining = questionImageRepository.findByQuestionIdIgnoreCaseOrderBySortOrderAscCreatedAtAsc(questionId);
        for (Question q : questionRepository.findBySourceRefIgnoreCaseAndDeletedAtIsNull(questionId)) {
            if (removedUrl.equals(q.getQuestionImageUrl())) {
                String replacement = remaining.isEmpty() ? null : remaining.get(0).getImageUrl();
                q.setQuestionImageUrl(replacement);
                questionRepository.save(q);
            }
        }
    }

    private void cleanupFile(UUID fileId) {
        if (fileId == null) return;
        uploadedFileRepository.findById(fileId).ifPresent(file -> {
            storageService.delete(file);
            try {
                uploadedFileRepository.deleteById(fileId);
            } catch (Exception ex) {
                log.warn("Could not delete uploaded file record {}: {}", fileId, ex.getMessage());
            }
        });
    }
}
