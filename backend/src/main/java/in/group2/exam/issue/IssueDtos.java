package in.group2.exam.issue;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class IssueDtos {
    private IssueDtos() {
    }

    public record ReportIssueRequest(
            UUID attemptId,
            @NotNull UUID questionId,
            @NotBlank @Size(max = 120) String mockTestNumber,
            @NotBlank String issueCategory,
            @NotBlank @Size(max = 4000) String description
    ) {
    }

    public record IssueView(
            UUID id, String referenceId, UUID userId, String studentName, String studentEmail,
            UUID courseId, String courseName, UUID attemptId, UUID mockTestId, String mockTestTitle,
            String mockTestNumber, UUID questionId, String questionRef, String questionText,
            String issueCategory, String description, String status, String resolutionNote,
            Instant resolvedAt, String resolvedBy, Instant createdAt, Instant updatedAt
    ) {
    }

    public record UpdateIssueRequest(
            @NotBlank String status,
            @Size(max = 4000) String resolutionNote
    ) {
    }
}
