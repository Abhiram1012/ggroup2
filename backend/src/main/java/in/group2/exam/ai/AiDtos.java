package in.group2.exam.ai;

import in.group2.exam.common.Enums.ReviewStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AiDtos {
    private AiDtos() {
    }

    public record ExplanationView(
            UUID id, UUID questionId, String language, String body, String provider, String model, boolean aiGenerated,
            String kind, String status, boolean cached, Instant createdAt, Instant updatedAt
    ) {
    }

    public record TutorRequest(
            @NotBlank(message = "Type a question first") @Size(max = 2000) String message,
            String language,
            UUID attemptId,
            UUID questionId,
            List<AiProvider.ChatTurn> history
    ) {
    }

    public record TutorResponse(
            String reply, String provider, String model, boolean aiGenerated, boolean fallback, List<String> suggestions
    ) {
    }

    public record ReportRequest(@NotBlank @Size(max = 1000) String reason) {
    }

    public record AdminExplanationUpdate(@NotBlank @Size(max = 12000) String body, @NotNull ReviewStatus status) {
    }

    public record AdminGenerateRequest(@NotNull UUID questionId, @NotBlank String language) {
    }

    public record ExplanationAdminView(
            UUID id, UUID questionId, String questionText, String language, String body, String provider, String model,
            boolean aiGenerated, String kind, String status, UUID reviewedBy, Instant reviewedAt, Instant createdAt, Instant updatedAt
    ) {
    }

    public record ReportView(UUID id, UUID explanationId, UUID questionId, String questionText, String reason, String status, String resolutionNote, Instant createdAt) {
    }

    public record UsageSummary(
            long requestsLast24h, long requestsThisMonth, long totalRequests, java.math.BigDecimal estimatedCostThisMonth,
            long promptTokensThisMonth, long completionTokensThisMonth, List<AiUsageLog> recent
    ) {
    }
}
