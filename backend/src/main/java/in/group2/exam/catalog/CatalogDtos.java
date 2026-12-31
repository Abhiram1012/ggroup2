package in.group2.exam.catalog;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class CatalogDtos {
    private CatalogDtos() {
    }

    public record ExamView(UUID id, String code, String name, String description, boolean active) {
    }

    public record TopicView(UUID id, String name) {
    }

    public record SubjectView(UUID id, UUID courseId, String name, String description, String color, int sortOrder, List<TopicView> topics, long questionCount) {
    }

    public record TestCard(
            UUID id, UUID courseId, UUID testSeriesId, String seriesTitle, String title, String description,
            int durationMinutes, int questionCount, int assignedQuestions, BigDecimal marksPerCorrect,
            BigDecimal negativeMarks, boolean randomizeQuestions, boolean randomizeOptions, int maxAttempts,
            Instant availableFrom, Instant availableUntil, boolean published, int attemptsUsed, boolean hasInProgressAttempt,
            int configuredQuestionCount, Map<String, Integer> sectionTargets
    ) {
    }

    public record CourseCard(
            UUID id, UUID examinationId, String examName, String examCode, String code, String slug, String name,
            String level, String summary, String description, BigDecimal price, BigDecimal originalPrice, String currency, int accessDays,
            boolean lifetimeAccess, boolean purchaseEnabled, boolean published, boolean featured, String badge,
            List<String> highlights, int sortOrder, long subjectCount, long testCount, Instant createdAt
    ) {
    }

    public record CourseDetail(CourseCard course, ExamView exam, List<SubjectView> subjects, List<TestCard> tests) {
    }

    public record Stats(long students, long courses, long mockTests, long questions) {
    }

    public record AnnouncementView(UUID id, String title, String body, Instant publishedAt) {
    }

    public record OverviewResponse(Map<String, String> settings, Stats stats, List<CourseCard> courses, List<ExamView> exams, List<AnnouncementView> announcements) {
    }
}
