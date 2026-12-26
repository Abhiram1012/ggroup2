package in.group2.exam.student;

import in.group2.exam.access.AccessService;
import in.group2.exam.access.CourseEntitlement;
import in.group2.exam.access.CourseEntitlementRepository;
import in.group2.exam.analytics.LeaderboardService;
import in.group2.exam.auth.AuthDtos.UserView;
import in.group2.exam.auth.User;
import in.group2.exam.auth.UserRepository;
import in.group2.exam.catalog.*;
import in.group2.exam.catalog.CatalogDtos.AnnouncementView;
import in.group2.exam.catalog.CatalogDtos.CourseDetail;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.exam.*;
import in.group2.exam.exam.ExamDtos.OptionView;
import in.group2.exam.exam.ExamDtos.ResultSummary;
import in.group2.exam.notification.Announcement;
import in.group2.exam.notification.AnnouncementRepository;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionOption;
import in.group2.exam.question.QuestionRepository;
import in.group2.exam.student.StudentDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StudentService {
    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final ExaminationRepository examinationRepository;
    private final MockTestRepository mockTestRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final CourseEntitlementRepository entitlementRepository;
    private final TestAttemptRepository attemptRepository;
    private final TestResultRepository resultRepository;
    private final TestAttemptRepository testAttemptRepository;
    private final BookmarkRepository bookmarkRepository;
    private final QuestionRepository questionRepository;
    private final AnnouncementRepository announcementRepository;
    private final AccessService accessService;
    private final CatalogService catalogService;
    private final LeaderboardService leaderboardService;
    private final NotificationService notificationService;
    private final ExamService examService;
    private final JdbcTemplate jdbc;

    // ---------- courses ----------

    public List<AvailableCourseView> availableCourses(UUID userId) {
        Instant now = Instant.now();
        Map<UUID, CourseEntitlement> entitlements = entitlementRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .collect(Collectors.toMap(CourseEntitlement::getCourseId, Function.identity(), (a, b) -> a));
        return courseRepository.findByPublishedTrueAndDeletedAtIsNullOrderBySortOrderAscNameAsc().stream().map(c -> {
            CourseEntitlement e = entitlements.get(c.getId());
            boolean owned = e != null;
            boolean usable = e != null && e.isUsableAt(now);
            boolean expired = owned && !usable && e.getRevokedAt() == null && e.getExpiresAt() != null && !e.getExpiresAt().isAfter(now);
            return new AvailableCourseView(catalogService.courseCard(c), owned, usable, expired, e == null ? null : e.getExpiresAt());
        }).toList();
    }

    public List<MyCourseView> myCourses(UUID userId) {
        Instant now = Instant.now();
        List<CourseEntitlement> entitlements = entitlementRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (entitlements.isEmpty()) return List.of();
        Map<UUID, Course> courses = courseRepository.findByIdInAndDeletedAtIsNull(entitlements.stream().map(CourseEntitlement::getCourseId).toList()).stream()
                .collect(Collectors.toMap(Course::getId, Function.identity()));
        Map<UUID, String> examNames = examinationRepository.findAll().stream().collect(Collectors.toMap(Examination::getId, Examination::getName));
        List<TestResult> results = resultRepository.findByUserIdOrderByCalculatedAtDesc(userId);
        Map<UUID, Set<UUID>> completedTestsByCourse = new HashMap<>();
        for (TestResult r : results) completedTestsByCourse.computeIfAbsent(r.getCourseId(), k -> new HashSet<>()).add(r.getMockTestId());
        Map<UUID, Long> inProgressByCourse = attemptRepository.findByUserIdAndStatusOrderByStartedAtDesc(userId, AttemptStatus.IN_PROGRESS).stream()
                .filter(a -> a.getDeadlineAt().isAfter(now))
                .collect(Collectors.groupingBy(TestAttempt::getCourseId, Collectors.counting()));
        List<MyCourseView> views = new ArrayList<>();
        for (CourseEntitlement e : entitlements) {
            Course c = courses.get(e.getCourseId());
            if (c == null) continue;
            boolean usable = e.isUsableAt(now);
            boolean expired = !usable && e.getRevokedAt() == null && e.getExpiresAt() != null && !e.getExpiresAt().isAfter(now);
            long days = e.getExpiresAt() == null ? -1 : Math.max(0, Duration.between(now, e.getExpiresAt()).toDays());
            int totalTests = (int) mockTestRepository.countByCourseIdAndDeletedAtIsNull(c.getId());
            int publishedTests = mockTestRepository.findByCourseIdAndPublishedTrueAndDeletedAtIsNullOrderByCreatedAtAsc(c.getId()).size();
            int completed = completedTestsByCourse.getOrDefault(c.getId(), Set.of()).size();
            views.add(new MyCourseView(c.getId(), c.getSlug(), c.getName(), examNames.getOrDefault(c.getExaminationId(), ""), c.getLevel(), c.getBadge(),
                    c.getSummary(), c.getDescription(), c.getPrice(), c.getCurrency(), c.getAccessDays(), c.isLifetimeAccess(),
                    c.getHighlights() == null ? List.of() : c.getHighlights(), e.getId(), e.getStartsAt(), e.getExpiresAt(),
                    e.getExpiresAt() == null && e.isActive() && e.getRevokedAt() == null, usable, expired, e.getRevokedAt() != null, days,
                    e.getSource().name(), publishedTests, completed, inProgressByCourse.getOrDefault(c.getId(), 0L).intValue()));
        }
        views.sort(Comparator.comparing(MyCourseView::usable).reversed().thenComparing(MyCourseView::expiresAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return views;
    }

    public CourseAccessView accessView(UUID userId, UUID courseId) {
        Instant now = Instant.now();
        CourseEntitlement e = entitlementRepository.findByUserIdAndCourseId(userId, courseId).orElse(null);
        if (e == null) {
            return new CourseAccessView(courseId, false, false, null, null, false, false, false, "Purchase this course to unlock its mock tests.");
        }
        boolean usable = e.isUsableAt(now);
        boolean revoked = e.getRevokedAt() != null || !e.isActive();
        boolean lifetime = usable && e.getExpiresAt() == null;
        boolean expired = !usable && !revoked && e.getExpiresAt() != null && !e.getExpiresAt().isAfter(now);
        String message;
        if (usable) message = lifetime ? "You have lifetime access to this course." : "Your access is active until " + e.getExpiresAt() + ".";
        else if (revoked) message = "Your access to this course was revoked. Please contact support.";
        else if (expired) message = "Your access expired. Renew this course to unlock its mock tests again.";
        else message = "Your access is not active yet.";
        return new CourseAccessView(courseId, usable, true, e.getStartsAt(), e.getExpiresAt(), lifetime, expired, revoked, message);
    }

    public CourseLearnView courseLearn(UUID userId, String slug) {
        Course course = courseRepository.findBySlugAndDeletedAtIsNull(slug)
                .filter(Course::isPublished)
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "That course was not found."));
        CourseAccessView access = accessView(userId, course.getId());
        CourseDetail detail = catalogService.courseDetail(course, userId, false);
        return new CourseLearnView(detail, access);
    }

    // ---------- dashboard ----------

    public DashboardResponse dashboard(UUID userId) {
        User user = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        Instant now = Instant.now();
        List<MyCourseView> mine = myCourses(userId);
        List<AvailableCourseView> available = availableCourses(userId);
        Set<UUID> usableCourseIds = mine.stream().filter(MyCourseView::usable).map(MyCourseView::id).collect(Collectors.toSet());

        List<ResultSummary> allResults = examService.listMyResults(userId);
        List<ResultSummary> usableResults = allResults.stream().filter(r -> usableCourseIds.contains(r.courseId())).toList();
        Set<UUID> completedTestIds = usableResults.stream().map(ResultSummary::mockTestId).collect(Collectors.toSet());

        Map<UUID, Long> submittedAttemptsByTest = attemptRepository.findByUserIdOrderByStartedAtDesc(userId).stream()
                .filter(a -> a.getStatus() != AttemptStatus.IN_PROGRESS)
                .collect(Collectors.groupingBy(TestAttempt::getMockTestId, Collectors.counting()));
        Map<UUID, UUID> inProgressByTest = new HashMap<>();
        for (TestAttempt a : attemptRepository.findByUserIdAndStatusOrderByStartedAtDesc(userId, AttemptStatus.IN_PROGRESS)) {
            if (a.getDeadlineAt().isAfter(now)) inProgressByTest.put(a.getMockTestId(), a.getId());
        }

        List<PendingTestView> pendingTests = new ArrayList<>();
        Set<UUID> availableTestIds = new HashSet<>();
        for (MyCourseView course : mine) {
            if (!course.usable()) continue;
            for (MockTest test : mockTestRepository.findByCourseIdAndPublishedTrueAndDeletedAtIsNullOrderByCreatedAtAsc(course.id())) {
                availableTestIds.add(test.getId());
                boolean hasInProgress = inProgressByTest.containsKey(test.getId());
                boolean completed = completedTestIds.contains(test.getId());
                int used = submittedAttemptsByTest.getOrDefault(test.getId(), 0L).intValue();
                boolean ready = (test.getAvailableFrom() == null || !now.isBefore(test.getAvailableFrom()))
                        && (test.getAvailableUntil() == null || !now.isAfter(test.getAvailableUntil()));
                if (!hasInProgress && !completed) {
                    int assigned = countAssignedQuestions(test.getId());
                    int effective = test.getQuestionCount() > 0 ? Math.min(test.getQuestionCount(), assigned) : assigned;
                    pendingTests.add(new PendingTestView(test.getId(), course.id(), course.slug(), course.name(), test.getTitle(), test.getDescription(),
                            test.getDurationMinutes(), effective, used, test.getMaxAttempts(), false, null, test.getAvailableFrom(), test.getAvailableUntil(), ready));
                } else if (hasInProgress) {
                    int assigned = countAssignedQuestions(test.getId());
                    int effective = test.getQuestionCount() > 0 ? Math.min(test.getQuestionCount(), assigned) : assigned;
                    pendingTests.add(new PendingTestView(test.getId(), course.id(), course.slug(), course.name(), test.getTitle(), test.getDescription(),
                            test.getDurationMinutes(), effective, used, test.getMaxAttempts(), true, inProgressByTest.get(test.getId()),
                            test.getAvailableFrom(), test.getAvailableUntil(), true));
                }
            }
        }
        pendingTests.sort(Comparator.comparing(PendingTestView::inProgress).reversed().thenComparing(PendingTestView::title));

        int totalTests = availableTestIds.size();
        int completedTests = completedTestIds.size();
        int inProgressCount = (int) pendingTests.stream().filter(PendingTestView::inProgress).count();
        int pendingCount = (int) pendingTests.stream().filter(p -> !p.inProgress()).count();
        int totalAttempts = usableResults.size();
        long studySeconds = usableResults.stream().mapToLong(ResultSummary::timeTakenSeconds).sum();
        int totalQuestionsInResults = usableResults.stream().mapToInt(ResultSummary::totalQuestions).sum();
        long avgTimePerQuestionMs = totalQuestionsInResults == 0 ? 0 : (studySeconds * 1000L) / totalQuestionsInResults;
        int correctSum = usableResults.stream().mapToInt(ResultSummary::correct).sum();
        int incorrectSum = usableResults.stream().mapToInt(ResultSummary::incorrect).sum();
        BigDecimal avgAccuracy = (correctSum + incorrectSum) == 0 ? BigDecimal.ZERO.setScale(2)
                : BigDecimal.valueOf(correctSum * 100.0 / (correctSum + incorrectSum)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal bestPercent = usableResults.stream()
                .filter(r -> r.maxMarks() != null && r.maxMarks().compareTo(BigDecimal.ZERO) > 0)
                .map(r -> r.score().multiply(BigDecimal.valueOf(100)).divide(r.maxMarks(), 2, RoundingMode.HALF_UP))
                .max(BigDecimal::compareTo).orElse(BigDecimal.ZERO.setScale(2));

        DashboardStats stats = new DashboardStats(totalTests, completedTests, pendingCount, inProgressCount, totalAttempts,
                bookmarkRepository.countByUserId(userId), avgAccuracy, bestPercent, studySeconds, avgTimePerQuestionMs);

        // Analytics come from the JSON breakdowns stored with each result.
        Map<String, SubjectAccuracy> subjectMap = new LinkedHashMap<>();
        Map<String, TopicAccuracy> topicMap = new LinkedHashMap<>();
        for (TestResult r : resultRepository.findByUserIdOrderByCalculatedAtDesc(userId)) {
            if (!usableCourseIds.contains(r.getCourseId())) continue;
            for (Map.Entry<String, Object> entry : r.getSubjectBreakdown().entrySet()) {
                if (!(entry.getValue() instanceof Map<?, ?> m)) continue;
                SubjectAccuracy agg = subjectMap.get(entry.getKey());
                int total = agg == null ? 0 : agg.total();
                int correct = (agg == null ? 0 : agg.correct()) + intOf(m.get("correct"));
                int incorrect = (agg == null ? 0 : agg.incorrect()) + intOf(m.get("incorrect"));
                int unanswered = (agg == null ? 0 : agg.unanswered()) + intOf(m.get("unanswered"));
                long timeMs = (agg == null ? 0 : agg.timeMs()) + longOf(m.get("timeMs"));
                int newTotal = total + intOf(m.get("total"));
                subjectMap.put(entry.getKey(), new SubjectAccuracy(entry.getKey(), newTotal, correct, incorrect, unanswered, pct(correct, newTotal), timeMs));
            }
            for (Map.Entry<String, Object> entry : r.getTopicBreakdown().entrySet()) {
                if (!(entry.getValue() instanceof Map<?, ?> m)) continue;
                TopicAccuracy agg = topicMap.get(entry.getKey());
                int total = agg == null ? 0 : agg.total();
                int correct = (agg == null ? 0 : agg.correct()) + intOf(m.get("correct"));
                int incorrect = (agg == null ? 0 : agg.incorrect()) + intOf(m.get("incorrect"));
                int unanswered = (agg == null ? 0 : agg.unanswered()) + intOf(m.get("unanswered"));
                long timeMs = (agg == null ? 0 : agg.timeMs()) + longOf(m.get("timeMs"));
                int newTotal = total + intOf(m.get("total"));
                topicMap.put(entry.getKey(), new TopicAccuracy(entry.getKey(), agg == null ? "" : agg.subject(), newTotal, correct, incorrect, unanswered, pct(correct, newTotal), timeMs));
            }
        }
        List<SubjectAccuracy> subjectAccuracy = subjectMap.values().stream().sorted(Comparator.comparingInt(SubjectAccuracy::total).reversed()).toList();
        List<TopicAccuracy> topics = new ArrayList<>(topicMap.values());
        List<TopicAccuracy> weak = topics.stream().filter(t -> t.total() >= 2 && t.accuracy() < 60).sorted(Comparator.comparingDouble(TopicAccuracy::accuracy)).limit(6).toList();
        List<TopicAccuracy> strong = topics.stream().filter(t -> t.total() >= 2 && t.accuracy() >= 75).sorted(Comparator.comparingDouble(TopicAccuracy::accuracy).reversed()).limit(6).toList();

        boolean leaderboardEnabled = "true".equalsIgnoreCase(catalogService.setting("leaderboard.enabled", "true"));
        List<LeaderboardRow> top = List.of();
        if (leaderboardEnabled) {
            try {
                top = leaderboardService.leaderboard(userId, "OVERALL", null, "ALL", 5).entries();
            } catch (ApiException ex) {
                top = List.of();
            }
        }

        List<Announcement> allAnnouncements = announcementRepository.findByActiveTrueAndPublishedAtIsNotNullOrderByPublishedAtDesc();
        Set<UUID> ownedCourseIds = mine.stream().map(MyCourseView::id).collect(Collectors.toSet());
        List<AnnouncementView> announcements = allAnnouncements.stream().filter(a -> switch (a.getAudienceType()) {
            case ALL -> true;
            case COURSE -> a.getCourseId() != null && ownedCourseIds.contains(a.getCourseId());
            case USERS -> a.getUserIds() != null && a.getUserIds().contains(userId);
        }).limit(6).map(a -> new AnnouncementView(a.getId(), a.getTitle(), a.getBody(), a.getPublishedAt())).toList();

        return new DashboardResponse(UserView.from(user), mine, available, stats, pendingTests, usableResults.stream().limit(5).toList(),
                subjectAccuracy, weak, strong, top, announcements, notificationService.unreadCount(userId), leaderboardEnabled, now);
    }

    private static int intOf(Object o) {
        return o instanceof Number n ? n.intValue() : 0;
    }

    private static long longOf(Object o) {
        return o instanceof Number n ? n.longValue() : 0L;
    }

    private static double pct(int correct, int total) {
        return total == 0 ? 0.0 : BigDecimal.valueOf(correct * 100.0 / total).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private int countAssignedQuestions(UUID mockTestId) {
        Long value = jdbc.queryForObject("select count(*) from mock_test_questions mtq join questions q on q.id = mtq.question_id where mtq.mock_test_id = ? and q.deleted_at is null and q.status = 'APPROVED'", Long.class, mockTestId);
        return value == null ? 0 : value.intValue();
    }

    // ---------- bookmarks ----------

    private boolean canSeeQuestion(UUID userId, Question q) {
        UUID courseId = subjectRepository.findById(q.getSubjectId()).map(Subject::getCourseId).orElse(null);
        if (courseId != null && accessService.hasAccess(userId, courseId)) return true;
        Long count = jdbc.queryForObject("""
                select count(*) from test_attempts a join attempt_questions aq on aq.attempt_id = a.id
                where a.user_id = ? and a.status in ('SUBMITTED', 'AUTO_SUBMITTED') and aq.question_id = ?
                """, Long.class, userId, q.getId());
        return count != null && count > 0;
    }

    public List<BookmarkView> listBookmarks(UUID userId) {
        Map<UUID, Question> questions = questionRepository.findByIdInAndDeletedAtIsNull(bookmarkRepository.findByUserIdOrderByCreatedAtDesc(userId).stream().map(Bookmark::getQuestionId).toList())
                .stream().collect(Collectors.toMap(Question::getId, Function.identity()));
        Map<UUID, String> subjectNames = new HashMap<>();
        Map<UUID, String> topicNames = new HashMap<>();
        List<BookmarkView> views = new ArrayList<>();
        for (Bookmark b : bookmarkRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
            Question q = questions.get(b.getQuestionId());
            if (q == null || q.getStatus() != QuestionStatus.APPROVED || !canSeeQuestion(userId, q)) continue;
            String subjectName = subjectNames.computeIfAbsent(q.getSubjectId(), id -> subjectRepository.findById(id).map(Subject::getName).orElse("General Studies"));
            String topicName = q.getTopicId() == null ? "General" : topicNames.computeIfAbsent(q.getTopicId(), id -> topicRepository.findById(id).map(Topic::getName).orElse("General"));
            List<OptionView> options = q.getOptions().stream().sorted(Comparator.comparingInt(QuestionOption::getSortOrder))
                    .map(o -> new OptionView(o.getOptionKey(), o.getOptionText(), o.getOptionImageUrl())).toList();
            List<String> keys = q.getOptions().stream().filter(QuestionOption::isCorrect).map(QuestionOption::getOptionKey).sorted().toList();
            views.add(new BookmarkView(q.getId(), q.getQuestionText(), q.getQuestionImageUrl(), options, keys, q.getExplanation(),
                    subjectName, topicName, q.getDifficulty().name(), q.getLanguage(), q.getSourceRef(), b.getCreatedAt()));
        }
        return views;
    }

    @Transactional
    public Map<String, Object> addBookmark(UUID userId, UUID questionId) {
        Question q = questionRepository.findByIdAndDeletedAtIsNull(questionId).filter(x -> x.getStatus() == QuestionStatus.APPROVED)
                .orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        if (!canSeeQuestion(userId, q)) throw ApiException.forbidden("COURSE_ACCESS_REQUIRED", "You can bookmark questions only from courses you can access.");
        if (!bookmarkRepository.existsByUserIdAndQuestionId(userId, questionId)) {
            bookmarkRepository.save(new Bookmark(userId, questionId));
        }
        return Map.of("bookmarked", true, "count", bookmarkRepository.countByUserId(userId));
    }

    @Transactional
    public Map<String, Object> removeBookmark(UUID userId, UUID questionId) {
        bookmarkRepository.deleteByUserIdAndQuestionId(userId, questionId);
        return Map.of("bookmarked", false, "count", bookmarkRepository.countByUserId(userId));
    }
}
