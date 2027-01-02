package in.group2.exam.admin;

import in.group2.exam.admin.AdminDtos.QuestionImageView;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.common.ApiException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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
    private final UploadedFileRepository uploadedFileRepository;
    private final StorageService storageService;
    private final AuditService auditService;

    private static final List<String> ALLOWED_TYPES = List.of("image/png", "image/jpeg", "image/webp", "image/gif");
    private static final long MAX_BYTES = 5L * 1024 * 1024;

    public List<QuestionImageView> list(String query) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return questionImageRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(image -> q.isEmpty() || image.getQuestionId().toLowerCase(Locale.ROOT).contains(q))
                .map(QuestionImageService::view)
                .toList();
    }

    private static QuestionImageView view(QuestionImage image) {
        return new QuestionImageView(image.getId(), image.getQuestionId(), image.getImageUrl(), image.getOriginalName(),
                image.getContentType(), image.getSizeBytes(), image.getCreatedAt(), image.getUpdatedAt());
    }

    private static void validateFile(String contentType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("EMPTY_FILE", "Choose an image to upload.");
        if (bytes.length > MAX_BYTES) throw ApiException.badRequest("IMAGE_TOO_LARGE", "Question image must be 5 MB or smaller.");
        String type = contentType == null ? "" : contentType.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_TYPES.contains(type)) {
            throw ApiException.badRequest("INVALID_IMAGE_TYPE", "Upload a PNG, JPG, WEBP or GIF image.");
        }
    }

    private static String resolveQuestionId(String originalName, String provided) {
        String id = provided == null ? "" : provided.trim();
        if (id.isEmpty()) {
            String name = originalName == null ? "" : originalName;
            int dot = name.lastIndexOf('.');
            if (dot > 0) name = name.substring(0, dot);
            id = name.trim();
        }
        if (id.isEmpty()) throw ApiException.badRequest("QUESTION_ID_REQUIRED", "Enter a question ID, or name the image file with its question ID.");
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

    private static Map<String, Object> details(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) map.put(String.valueOf(pairs[i]), pairs[i + 1]);
        return map;
    }

    @Transactional
    public QuestionImageView upload(UserPrincipal actor, String originalName, String contentType, byte[] bytes, String baseUrl, String questionId) {
        validateFile(contentType, bytes);
        String resolvedQuestionId = resolveQuestionId(originalName, questionId);
        if (questionImageRepository.existsByQuestionIdIgnoreCase(resolvedQuestionId)) {
            throw ApiException.conflict("DUPLICATE_QUESTION_IMAGE", "An image is already linked to question ID " + resolvedQuestionId + ". Replace or delete it first.");
        }
        String safeName = originalName == null || originalName.isBlank() ? resolvedQuestionId + ".png" : originalName;
        String type = contentType.trim().toLowerCase(Locale.ROOT);
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMAGE", safeName, type, bytes);
        Instant now = Instant.now();
        QuestionImage image = new QuestionImage();
        image.setQuestionId(resolvedQuestionId);
        image.setUploadedFileId(stored.getId());
        image.setImageUrl(imageUrl(baseUrl, stored.getId()));
        image.setOriginalName(safeName.length() > 255 ? safeName.substring(safeName.length() - 255) : safeName);
        image.setContentType(type);
        image.setSizeBytes(bytes.length);
        image.setCreatedBy(actor.getId());
        image.setUpdatedBy(actor.getId());
        image.setCreatedAt(now);
        image.setUpdatedAt(now);
        questionImageRepository.save(image);
        auditService.log(actor.getId(), actor.getEmail(), "UPLOAD_QUESTION_IMAGE", "QUESTION_IMAGE", image.getId().toString(),
                details("questionId", resolvedQuestionId, "imageUrl", image.getImageUrl(), "sizeBytes", bytes.length));
        return view(image);
    }

    @Transactional
    public QuestionImageView replace(UserPrincipal actor, UUID id, String originalName, String contentType, byte[] bytes, String baseUrl, String questionId) {
        QuestionImage image = questionImageRepository.findById(id).orElseThrow(() -> ApiException.notFound("QUESTION_IMAGE_NOT_FOUND", "Question image not found."));
        validateFile(contentType, bytes);
        String resolvedQuestionId = questionId == null || questionId.isBlank() ? image.getQuestionId() : resolveQuestionId(originalName, questionId);
        if (questionImageRepository.existsByQuestionIdIgnoreCaseAndIdNot(resolvedQuestionId, id)) {
            throw ApiException.conflict("DUPLICATE_QUESTION_IMAGE", "An image is already linked to question ID " + resolvedQuestionId + ". Choose a different question ID.");
        }
        String safeName = originalName == null || originalName.isBlank() ? resolvedQuestionId + ".png" : originalName;
        String type = contentType.trim().toLowerCase(Locale.ROOT);
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMAGE", safeName, type, bytes);
        UUID oldFileId = image.getUploadedFileId();
        image.setQuestionId(resolvedQuestionId);
        image.setUploadedFileId(stored.getId());
        image.setImageUrl(imageUrl(baseUrl, stored.getId()));
        image.setOriginalName(safeName.length() > 255 ? safeName.substring(safeName.length() - 255) : safeName);
        image.setContentType(type);
        image.setSizeBytes(bytes.length);
        image.setUpdatedBy(actor.getId());
        image.setUpdatedAt(Instant.now());
        questionImageRepository.save(image);
        cleanupFile(oldFileId);
        auditService.log(actor.getId(), actor.getEmail(), "REPLACE_QUESTION_IMAGE", "QUESTION_IMAGE", image.getId().toString(),
                details("questionId", resolvedQuestionId, "imageUrl", image.getImageUrl(), "sizeBytes", bytes.length));
        return view(image);
    }

    @Transactional
    public void delete(UserPrincipal actor, UUID id) {
        QuestionImage image = questionImageRepository.findById(id).orElseThrow(() -> ApiException.notFound("QUESTION_IMAGE_NOT_FOUND", "Question image not found."));
        UUID fileId = image.getUploadedFileId();
        String questionId = image.getQuestionId();
        questionImageRepository.delete(image);
        cleanupFile(fileId);
        auditService.log(actor.getId(), actor.getEmail(), "DELETE_QUESTION_IMAGE", "QUESTION_IMAGE", id.toString(), details("questionId", questionId));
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
