package in.group2.exam.catalog;

import in.group2.exam.admin.PlatformSetting;
import in.group2.exam.admin.PlatformSettingRepository;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.exam.TestAttempt;
import in.group2.exam.exam.TestAttemptRepository;
import in.group2.exam.notification.Announcement;
import in.group2.exam.notification.AnnouncementRepository;
import in.group2.exam.question.QuestionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

import static in.group2.exam.catalog.CatalogDtos.*;

@Service
@RequiredArgsConstructor
public class CatalogService {
    private final ExaminationRepository examinationRepository;
    private final CourseRepository courseRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final TestSeriesRepository testSeriesRepository;
    private final MockTestRepository mockTestRepository;
    private final QuestionRepository questionRepository;
    private final PlatformSettingRepository settingRepository;
    private final AnnouncementRepository announcementRepository;
    private final TestAttemptRepository attemptRepository;
    private final JdbcTemplate jdbc;

    public Map<String, String> publicSettings() {
        Map<String, String> map = new LinkedHashMap<>();
        for (PlatformSetting setting : settingRepository.findByPublicSettingTrueOrderByKeyAsc()) {
            map.put(setting.getKey(), setting.getValue());
        }
        return map;
    }

    public String setting(String key, String fallback) {
        return settingRepository.findById(key).map(PlatformSetting::getValue).orElse(fallback);
    }

    public ExamView examView(Examination e) {
        return new ExamView(e.getId(), e.getCode(), e.getName(), e.getDescription(), e.isActive());
    }

    public CourseCard courseCard(Course c) {
        String examName = examinationRepository.findById(c.getExaminationId()).map(Examination::getName).orElse("");
        String examCode = examinationRepository.findById(c.getExaminationId()).map(Examination::getCode).orElse("");
        long subjectCount = count("select count(*) from subjects where course_id = ? and deleted_at is null", c.getId());
        long testCount = count("select count(*) from mock_tests where course_id = ? and published = true and deleted_at is null", c.getId());
        return new CourseCard(c.getId(), c.getExaminationId(), examName, examCode, c.getCode(), c.getSlug(), c.getName(), c.getLevel(),
                c.getSummary(), c.getDescription(), c.getPrice(), c.getOriginalPrice(), c.getCurrency(), c.getAccessDays(), c.isLifetimeAccess(),
                c.isPurchaseEnabled(), c.isPublished(), c.isFeatured(), c.getBadge(),
                c.getHighlights() == null ? List.of() : c.getHighlights(), c.getSortOrder(), subjectCount, testCount, c.getCreatedAt());
    }

    public TestCard testCard(MockTest t, String seriesTitle, int assigned, int attemptsUsed, boolean inProgress) {
        int effective = t.getQuestionCount() > 0 ? Math.min(t.getQuestionCount(), assigned) : assigned;
        return new TestCard(t.getId(), t.getCourseId(), t.getTestSeriesId(), seriesTitle, t.getTitle(), t.getDescription(),
                t.getDurationMinutes(), effective, assigned, t.getMarksPerCorrect(), t.getNegativeMarks(), t.isRandomizeQuestions(),
                t.isRandomizeOptions(), t.getMaxAttempts(), t.getAvailableFrom(), t.getAvailableUntil(), t.isPublished(), attemptsUsed, inProgress,
                t.getQuestionCount(), t.getSectionTargets() == null ? Map.of() : new LinkedHashMap<>(t.getSectionTargets()));
    }

    public CourseDetail courseDetail(Course course, UUID userId, boolean includeUnpublished) {
        Examination exam = examinationRepository.findById(course.getExaminationId()).orElse(null);
        ExamView examView = exam == null ? null : examView(exam);
        List<Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId());
        Map<UUID, List<TopicView>> topicsBySubject = new HashMap<>();
        if (!subjects.isEmpty()) {
            List<UUID> subjectIds = subjects.stream().map(Subject::getId).toList();
            topicRepository.findBySubjectIdInAndDeletedAtIsNull(subjectIds).stream()
                    .sorted(Comparator.comparingInt(Topic::getSortOrder).thenComparing(Topic::getName))
                    .forEach(t -> topicsBySubject.computeIfAbsent(t.getSubjectId(), k -> new ArrayList<>()).add(new TopicView(t.getId(), t.getName())));
        }
        Map<UUID, Long> questionCounts = new HashMap<>();
        for (Subject s : subjects) {
            questionCounts.put(s.getId(), count("select count(*) from questions where subject_id = ? and status = 'APPROVED' and deleted_at is null", s.getId()));
        }
        List<SubjectView> subjectViews = subjects.stream().map(s -> new SubjectView(s.getId(), s.getCourseId(), s.getName(), s.getDescription(),
                s.getColor(), s.getSortOrder(), topicsBySubject.getOrDefault(s.getId(), List.of()), questionCounts.getOrDefault(s.getId(), 0L))).toList();

        Map<UUID, String> seriesById = testSeriesRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(course.getId()).stream()
                .collect(Collectors.toMap(TestSeries::getId, TestSeries::getTitle));
        List<MockTest> tests = includeUnpublished
                ? mockTestRepository.findByCourseIdAndDeletedAtIsNullOrderByCreatedAtAsc(course.getId())
                : mockTestRepository.findByCourseIdAndPublishedTrueAndDeletedAtIsNullOrderByCreatedAtAsc(course.getId());
        Map<UUID, Integer> attemptsByTest = new HashMap<>();
        Set<UUID> inProgressTests = new HashSet<>();
        if (userId != null) {
            Map<UUID, Long> counts = attemptRepository.findByUserIdOrderByStartedAtDesc(userId).stream()
                    .filter(a -> a.getStatus() != AttemptStatus.IN_PROGRESS)
                    .collect(Collectors.groupingBy(TestAttempt::getMockTestId, Collectors.counting()));
            counts.forEach((k, v) -> attemptsByTest.put(k, v.intValue()));
            attemptRepository.findByUserIdAndStatusOrderByStartedAtDesc(userId, AttemptStatus.IN_PROGRESS)
                    .forEach(a -> inProgressTests.add(a.getMockTestId()));
        }
        List<TestCard> testCards = tests.stream().map(t -> {
            int assigned = (int) count("select count(*) from mock_test_questions mtq join questions q on q.id = mtq.question_id where mtq.mock_test_id = ? and q.deleted_at is null and q.status = 'APPROVED'", t.getId());
            return testCard(t, t.getTestSeriesId() == null ? null : seriesById.get(t.getTestSeriesId()), assigned,
                    attemptsByTest.getOrDefault(t.getId(), 0), inProgressTests.contains(t.getId()));
        }).toList();
        return new CourseDetail(courseCard(course), examView, subjectViews, testCards);
    }

    public OverviewResponse overview() {
        List<CourseCard> courses = courseRepository.findByPublishedTrueAndDeletedAtIsNullOrderBySortOrderAscNameAsc().stream().map(this::courseCard).toList();
        List<ExamView> exams = examinationRepository.findByActiveTrueAndDeletedAtIsNullOrderByNameAsc().stream().map(this::examView).toList();
        long students = count("select count(distinct u.id) from users u join user_roles ur on ur.user_id = u.id join roles r on r.id = ur.role_id where r.name = 'STUDENT' and u.deleted_at is null");
        long mockTests = mockTestRepository.countPublished();
        long questions = questionRepository.countByStatusActive(QuestionStatus.APPROVED);
        long publishedCourses = courses.size();
        List<AnnouncementView> announcements = announcementRepository.findByActiveTrueAndPublishedAtIsNotNullOrderByPublishedAtDesc().stream().limit(5)
                .map(a -> new AnnouncementView(a.getId(), a.getTitle(), a.getBody(), a.getPublishedAt())).toList();
        return new OverviewResponse(publicSettings(), new Stats(students, publishedCourses, mockTests, questions), courses, exams, announcements);
    }

    private long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0L : value;
    }
}
