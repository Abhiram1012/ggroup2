package in.group2.exam.student;

import in.group2.exam.auth.AuthDtos.UserView;
import in.group2.exam.catalog.CatalogDtos.AnnouncementView;
import in.group2.exam.catalog.CatalogDtos.CourseCard;
import in.group2.exam.catalog.CatalogDtos.CourseDetail;
import in.group2.exam.exam.ExamDtos.OptionView;
import in.group2.exam.exam.ExamDtos.ResultSummary;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class StudentDtos {
    private StudentDtos() {
    }

    public record MyCourseView(
            UUID id, String slug, String name, String examName, String level, String badge, String summary, String description,
            BigDecimal price, String currency, int accessDays, boolean lifetimeAccess, List<String> highlights,
            UUID entitlementId, Instant startsAt, Instant expiresAt, boolean lifetime, boolean usable, boolean expired,
            boolean revoked, long daysRemaining, String source, int totalTests, int completedTests, int inProgressTests
    ) {
    }

    public record AvailableCourseView(CourseCard course, boolean owned, boolean usable, boolean expired, Instant expiresAt) {
    }

    public record DashboardStats(
            int totalTests, int completedTests, int pendingTests, int inProgressTests, int totalAttempts, long bookmarkedQuestions,
            BigDecimal averageAccuracy, BigDecimal bestScorePercent, long studyTimeSeconds, long avgTimePerQuestionMs
    ) {
    }

    public record SubjectAccuracy(String name, int total, int correct, int incorrect, int unanswered, double accuracy, long timeMs) {
    }

    public record TopicAccuracy(String name, String subject, int total, int correct, int incorrect, int unanswered, double accuracy, long timeMs) {
    }

    public record PendingTestView(
            UUID testId, UUID courseId, String courseSlug, String courseName, String title, String description,
            int durationMinutes, int questionCount, int attemptsUsed, int maxAttempts, boolean inProgress,
            UUID inProgressAttemptId, Instant availableFrom, Instant availableUntil, boolean ready
    ) {
    }

    public record CourseAccessView(
            UUID courseId, boolean hasAccess, boolean owned, Instant startsAt, Instant expiresAt, boolean lifetime,
            boolean expired, boolean revoked, String message
    ) {
    }

    public record CourseLearnView(CourseDetail detail, CourseAccessView access) {
    }

    public record BookmarkView(
            UUID questionId, String questionText, String questionImageUrl, List<OptionView> options, List<String> correctKeys,
            String explanation, String subjectName, String topicName, String difficulty, String language, String sourceRef,
            Instant bookmarkedAt
    ) {
    }

    public record DashboardResponse(
            UserView user, List<MyCourseView> myCourses, List<AvailableCourseView> availableCourses, DashboardStats stats,
            List<PendingTestView> pendingTests, List<ResultSummary> recentResults, List<SubjectAccuracy> subjectAccuracy,
            List<TopicAccuracy> weakTopics, List<TopicAccuracy> strongTopics, List<LeaderboardRow> topLeaderboard,
            List<AnnouncementView> announcements, long unreadNotifications, boolean leaderboardEnabled, Instant serverTime
    ) {
    }

    public record LeaderboardRow(
            int rank, String displayName, BigDecimal score, BigDecimal maxMarks, BigDecimal accuracy,
            int timeTakenSeconds, Instant calculatedAt, boolean me
    ) {
    }

    public record LeaderboardResponse(
            String scope, UUID scopeId, String scopeName, String period, Instant periodStart, Instant generatedAt,
            String rules, List<LeaderboardRow> entries, LeaderboardRow myEntry
    ) {
    }
}
