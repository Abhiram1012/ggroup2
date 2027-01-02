package in.group2.exam.admin;

import in.group2.exam.auth.AuthDtos.UserView;
import in.group2.exam.catalog.CatalogDtos.CourseCard;
import in.group2.exam.common.Enums.*;
import in.group2.exam.exam.ExamDtos.ResultSummary;
import in.group2.exam.payment.PaymentDtos.PurchaseView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() {
    }

    public record AdminDashboard(
            long totalUsers, long activeUsers, long paidUsers, long newUsersThisMonth,
            long coursePurchases, long paidPurchases, BigDecimal totalRevenue, BigDecimal revenueThisMonth,
            long examinations, long courses, long mockTests, long publishedMockTests, long questions, long approvedQuestions,
            long testsTaken, long testsTakenThisMonth, long aiExplanations, long openTickets, long pendingRefundReports,
            List<PurchaseView> recentTransactions, List<Map<String, Object>> revenueByMonth, List<Map<String, Object>> salesByCourse,
            List<AdminAuditLog> recentAudit
    ) {
    }

    public record ExaminationRequest(
            @NotBlank @Size(max = 30) String code,
            @NotBlank @Size(max = 160) String name,
            @Size(max = 2000) String description,
            boolean active
    ) {
    }

    public record CourseRequest(
            @NotNull UUID examinationId,
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 80) String slug,
            @NotBlank @Size(max = 160) String name,
            @NotBlank @Size(max = 40) String level,
            @Size(max = 300) String summary,
            @Size(max = 5000) String description,
            @NotNull @DecimalMin("0.00") @DecimalMax("1000000.00") BigDecimal price,
            @DecimalMin("0.00") @DecimalMax("1000000.00") BigDecimal originalPrice,
            @Min(1) @Max(3650) int accessDays,
            boolean lifetimeAccess,
            boolean purchaseEnabled,
            boolean published,
            boolean featured,
            @Size(max = 40) String badge,
            List<String> highlights,
            int sortOrder
    ) {
    }

    public record SubjectRequest(
            @NotNull UUID courseId,
            @NotBlank @Size(max = 140) String name,
            @Size(max = 400) String description,
            @Size(max = 20) String color,
            int sortOrder
    ) {
    }

    public record TopicRequest(@NotNull UUID subjectId, @NotBlank @Size(max = 160) String name, int sortOrder) {
    }

    public record TestSeriesRequest(
            @NotNull UUID courseId, @NotBlank @Size(max = 160) String title, @Size(max = 3000) String description,
            boolean published, int sortOrder
    ) {
    }

    public record MockTestRequest(
            @NotNull UUID courseId,
            UUID testSeriesId,
            @NotBlank @Size(max = 180) String title,
            @Size(max = 4000) String description,
            @Min(1) @Max(360) int durationMinutes,
            @Min(0) @Max(500) int questionCount,
            @NotNull @DecimalMin("0.01") @DecimalMax("100.00") BigDecimal marksPerCorrect,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal negativeMarks,
            boolean randomizeQuestions,
            boolean randomizeOptions,
            @Min(0) @Max(1000) int maxAttempts,
            Instant availableFrom,
            Instant availableUntil,
            boolean published,
            Map<String, Integer> sectionTargets
    ) {
    }

    public record AssignQuestionsRequest(@NotNull List<UUID> questionIds) {
    }

    public record OptionRequest(
            @NotBlank @Pattern(regexp = "[A-F]") String key,
            @NotBlank @Size(max = 2000) String text,
            @Size(max = 1000) String imageUrl,
            boolean correct
    ) {
    }

    public record QuestionRequest(
            @NotNull UUID subjectId,
            UUID topicId,
            UUID questionGroupId,
            @NotBlank @Pattern(regexp = "en|te") String language,
            @NotBlank @Size(max = 6000) String questionText,
            @Size(max = 1000) String questionImageUrl,
            @NotNull Difficulty difficulty,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal marks,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal negativeMarks,
            @Size(max = 300) String sourceRef,
            @Size(max = 12000) String explanation,
            @NotNull QuestionStatus status,
            @NotNull @Size(min = 4, max = 6, message = "A question needs 4 to 6 options") @Valid List<OptionRequest> options,
            Boolean allowDuplicate
    ) {
    }

    public record QuestionAdminView(
            UUID id, UUID questionGroupId, UUID subjectId, String subjectName, UUID courseId, String courseName,
            UUID examinationId, String examName,
            UUID topicId, String topicName, String language, String questionText, String questionImageUrl,
            Difficulty difficulty, BigDecimal marks, BigDecimal negativeMarks, String sourceRef, String explanation,
            QuestionStatus status, int currentVersion, String contentHash, List<OptionRequest> options,
            Instant createdAt, Instant updatedAt, boolean duplicateHashExists
    ) {
    }

    public record CouponRequest(
            @NotBlank @Size(max = 40) String code,
            @Size(max = 255) String description,
            @NotNull DiscountType discountType,
            @NotNull @DecimalMin("0.01") BigDecimal discountValue,
            @DecimalMin("0.01") BigDecimal maxDiscount,
            UUID courseId,
            @Min(0) Integer maxUses,
            @Min(1) @Max(100) int perUserLimit,
            Instant validFrom,
            Instant validUntil,
            boolean active
    ) {
    }

    public record CouponView(
            UUID id, String code, String description, String discountType, BigDecimal discountValue, BigDecimal maxDiscount,
            UUID courseId, String courseName, int maxUses, int usedCount, int remainingUses, int perUserLimit, Instant validFrom,
            Instant validUntil, boolean active, Instant createdAt
    ) {
    }

    public record QuestionVersionView(
            Long id, int versionNo, UUID changedBy, String changedByName, Instant createdAt, Map<String, Object> snapshot
    ) {
    }

    public record AdminUserView(
            UserView user, boolean locked, Instant lockedUntil, Instant lastLoginAt, long purchaseCount, long entitlementCount
    ) {
    }

    public record EntitlementView(
            UUID id, UUID userId, UUID courseId, String courseName, String source, Instant startsAt, Instant expiresAt,
            boolean active, Instant revokedAt, String notes, boolean usable
    ) {
    }

    public record AdminUserDetail(
            AdminUserView account, List<EntitlementView> entitlements, List<PurchaseView> purchases, List<ResultSummary> results
    ) {
    }

    public record UserStatusRequest(@NotNull Boolean enabled, Boolean accountNonLocked, Boolean unlock) {
    }

    public record GrantAccessRequest(
            @NotNull UUID courseId, Instant expiresAt, boolean lifetime, @Size(max = 500) String notes, boolean complimentary
    ) {
    }

    public record RefundRequest(@NotBlank @Size(max = 500) String reason) {
    }

    public record AnnouncementRequest(
            @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 5000) String body,
            @NotNull AudienceType audienceType,
            UUID courseId,
            List<UUID> userIds,
            boolean publishNow
    ) {
    }

    public record AnnouncementAdminView(
            UUID id, String title, String body, String audienceType, UUID courseId, String courseName, List<UUID> userIds,
            boolean active, Instant publishedAt, Instant createdAt
    ) {
    }

    public record SettingsUpdateRequest(@NotNull Map<String, String> values) {
    }

    public record SupportReplyRequest(@NotNull TicketStatus status, @Size(max = 4000) String response) {
    }

    public record ImportRowsUpdateRequest(@NotNull List<Map<String, Object>> rows) {
    }

    public record ImportCommitRequest(boolean publish, boolean addToMockTest) {
    }

    public record ImportBatchView(
            UUID id, String fileName, String status, UUID courseId, UUID subjectId, UUID topicId, UUID mockTestId, int totalRows,
            int validRows, int errorRows, int duplicateRows, List<Map<String, Object>> rows, List<Map<String, Object>> report,
            List<Map<String, Object>> sectionSummary, boolean sectionValid, Instant createdAt, Instant committedAt
    ) {
    }

    public record QuestionImageView(
            UUID id, String questionId, String imageUrl, String originalName, String contentType, long sizeBytes,
            String associationStatus, String errorMessage, int sortOrder, Instant createdAt, Instant updatedAt
    ) {
    }

    public record QuestionImagePageView(
            List<QuestionImageView> items, long total, int page, int size, int totalPages,
            long linkedCount, long pendingCount, long errorCount
    ) {
    }

    public record PdfUploadResult(
            UUID fileId, String fileName, long sizeBytes, String extractedText, int extractedCharacters, String message
    ) {
    }

}
