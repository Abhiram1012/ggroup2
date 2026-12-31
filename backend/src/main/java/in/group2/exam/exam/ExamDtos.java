package in.group2.exam.exam;

import in.group2.exam.common.Enums.AnswerStatus;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ExamDtos {
    private ExamDtos() {
    }

    public record OptionView(String key, String text, String imageUrl) {
    }

    public record AttemptQuestionView(
            UUID questionId, int order, String questionText, String questionImageUrl, List<OptionView> options,
            BigDecimal marks, BigDecimal negativeMarks, String subjectName, String topicName, String difficulty,
            String language, String sourceRef, String selectedOptionKey, AnswerStatus status, boolean markedForReview,
            long timeSpentMs, int visitCount, List<String> correctKeys, String explanation,
            String translatedQuestionText, List<OptionView> translatedOptions
    ) {
    }

    public record Counts(int notVisited, int notAnswered, int answered, int marked, int answeredMarked, int total) {
        public int answeredTotal() {
            return answered + answeredMarked;
        }
    }

    public record AttemptState(
            UUID attemptId, UUID mockTestId, UUID courseId, String testTitle, String courseName, String status,
            Instant startedAt, Instant deadlineAt, Instant submittedAt, Instant serverTime, long remainingSeconds,
            int durationMinutes, int totalQuestions, BigDecimal maxMarks, Counts counts, boolean submitted,
            List<AttemptQuestionView> questions
    ) {
    }

    public record AnswerSaveRequest(
            String selectedOptionKey, Boolean markedForReview, Long timeDeltaMs, boolean visit, boolean clearResponse
    ) {
    }

    public record AnswerSaveResponse(
            UUID questionId, String selectedOptionKey, AnswerStatus status, boolean markedForReview, long timeSpentMs,
            int visitCount, Instant serverTime, long remainingSeconds, boolean expired, String attemptStatus
    ) {
    }

    public record HeartbeatRequest(@NotNull UUID questionId, Long timeDeltaMs) {
    }

    public record ResumeRequest(Long hiddenMs) {
    }

    public record ResumeResponse(long remainingSeconds, String attemptStatus, boolean expired) {
    }

    public record SubmitResponse(UUID attemptId, String status, Instant submittedAt, String redirect) {
    }

    public record ReviewQuestion(
            int order, UUID questionId, String questionText, String questionImageUrl, List<OptionView> options,
            String selectedOptionKey, List<String> correctKeys, String status, BigDecimal marksAwarded,
            BigDecimal marks, BigDecimal negativeMarks, long timeSpentMs, int visitCount, boolean markedForReview,
            String explanation, String subjectName, String topicName, String difficulty, String language, String sourceRef
    ) {
    }

    public record ResultView(
            UUID attemptId, UUID mockTestId, String testTitle, UUID courseId, String courseName, String status,
            Instant startedAt, Instant submittedAt, int totalQuestions, int attempted, int correct, int incorrect,
            int unanswered, BigDecimal totalMarks, BigDecimal negativeMarks, BigDecimal score, BigDecimal maxMarks,
            BigDecimal accuracy, int timeTakenSeconds, long avgTimePerQuestionMs, java.util.Map<String, Object> subjectBreakdown,
            java.util.Map<String, Object> topicBreakdown, java.util.Map<String, Object> timeBreakdown,
            int rank, int totalParticipants, BigDecimal percentile, List<ReviewQuestion> questions
    ) {
    }

    public record ResultSummary(
            UUID attemptId, UUID mockTestId, String testTitle, UUID courseId, String courseName, BigDecimal score,
            BigDecimal maxMarks, BigDecimal accuracy, int correct, int incorrect, int unanswered, int totalQuestions,
            int timeTakenSeconds, Instant submittedAt, String status, int rank, int totalParticipants
    ) {
    }
}
