package in.group2.exam.config;

import in.group2.exam.access.AccessService;
import in.group2.exam.auth.Role;
import in.group2.exam.auth.RoleRepository;
import in.group2.exam.auth.User;
import in.group2.exam.auth.UserRepository;
import in.group2.exam.catalog.*;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.common.Enums.Difficulty;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.exam.TestAttempt;
import in.group2.exam.exam.TestAttemptRepository;
import in.group2.exam.exam.TestResult;
import in.group2.exam.exam.TestResultRepository;
import in.group2.exam.notification.Announcement;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.payment.Coupon;
import in.group2.exam.payment.CouponRepository;
import in.group2.exam.payment.Purchase;
import in.group2.exam.payment.PurchaseRepository;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionOption;
import in.group2.exam.question.QuestionRepository;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Seeds demo accounts and an APPSC Group 2 catalogue on first start.
 * Disable with SEED_ENABLED=false in production.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataSeeder implements ApplicationRunner {
    private final AppProperties properties;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final ExaminationRepository examinationRepository;
    private final CourseRepository courseRepository;
    private final CoursePricingHistoryRepository pricingHistoryRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final TestSeriesRepository testSeriesRepository;
    private final MockTestRepository mockTestRepository;
    private final QuestionRepository questionRepository;
    private final PurchaseRepository purchaseRepository;
    private final CouponRepository couponRepository;
    private final TestAttemptRepository attemptRepository;
    private final TestResultRepository resultRepository;
    private final AccessService accessService;
    private final NotificationService notificationService;
    private final JdbcTemplate jdbc;
    private final Map<String, Question> seededPaperQuestionCache = new HashMap<>();

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!properties.getSeed().isEnabled()) return;
        try {
            User admin = ensureUser("Admin", "admin@group2.in", "9000000001", properties.getSeed().getAdminEmail(), properties.getSeed().getAdminPassword(), "SUPER_ADMIN");
            User student = ensureUser("Ananya Rao", "ananya.rao@example.com", "9876543210", properties.getSeed().getStudentEmail(), properties.getSeed().getStudentPassword(), "STUDENT");
            User priya = ensureUser("Priya Reddy", "Priya Reddy", "9876543211", "priya.reddy@example.com", properties.getSeed().getStudentPassword(), "STUDENT");
            User arjun = ensureUser("Arjun Kumar", "Arjun Kumar", "9876543212", "arjun.kumar@example.com", properties.getSeed().getStudentPassword(), "STUDENT");

            if (examinationRepository.findByCodeIgnoreCaseAndDeletedAtIsNull("APPSC-G2").isEmpty()) {
                seedCatalogue(admin);
                log.info("Seeded demo examinations, courses, tests and question bank");
            }

            deactivateNonApExams();
            seedAppscMockPapers(admin);

            seedDemoCommerce(admin, student, priya, arjun);
            seedAnnouncement(admin);
        } catch (Exception ex) {
            log.error("Demo data seeding failed: {}", ex.getMessage(), ex);
            throw new IllegalStateException("Demo data seeding failed", ex);
        }
    }

    private void deactivateNonApExams() {
        Instant now = Instant.now();
        examinationRepository.findAll().stream()
                .filter(e -> !e.getCode().startsWith("APPSC-G2"))
                .forEach(e -> {
                    e.setActive(false);
                    e.setDeletedAt(now);
                    e.setUpdatedAt(now);
                    examinationRepository.save(e);
                });
        courseRepository.findByDeletedAtIsNullOrderBySortOrderAsc().stream()
                .filter(c -> !c.getCode().startsWith("APPSC-G2-"))
                .forEach(c -> {
                    c.setPublished(false);
                    c.setPurchaseEnabled(false);
                    c.setDeletedAt(now);
                    c.setUpdatedAt(now);
                    courseRepository.save(c);
                });
    }

    /** Adds the supplied 150-question Mock 09 in both exam languages, with the screening-test timing and marking. */
    private void seedAppscMock09(User admin) {
        Course course = courseRepository.findByCodeIgnoreCase("APPSC-G2-PRELIMS")
                .filter(c -> c.getDeletedAt() == null).orElse(null);
        if (course == null) return;

        Map<String, String> subjectNames = Map.of(
                "IH", "Indian History", "GEO", "Geography", "SOC", "Indian Society",
                "CA", "Current Affairs", "MA", "Mental Ability");
        Map<String, Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId())
                .stream().collect(java.util.stream.Collectors.toMap(Subject::getName, s -> s));
        subjects.computeIfAbsent("Indian Society", ignored -> subject(course, "Indian Society", "#8B6FA8", 8));
        List<Question> english = new ArrayList<>();
        List<Question> telugu = new ArrayList<>();
        Map<String, Topic> topicCache = new HashMap<>();
        int questionIndex = 0;

        try (Reader reader = new InputStreamReader(new ClassPathResource("seed-data/group2_prelims_mock09_source.csv").getInputStream(), StandardCharsets.UTF_8);
             CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setTrim(true).build().parse(reader)) {
            for (CSVRecord row : parser) {
                String questionId = row.get("question_id");
                String section = row.get("section");
                Subject subject = subjects.get(subjectNames.get(section));
                if (subject == null) throw new IllegalStateException("Mock 09 is missing APPSC subject for section " + section);

                String topicName = row.get("subtopic");
                String topicKey = subject.getId() + ":" + topicName.toLowerCase(Locale.ROOT);
                Topic topic = topicCache.computeIfAbsent(topicKey, ignored ->
                        topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).stream()
                                .filter(t -> t.getName().equalsIgnoreCase(topicName)).findFirst()
                                .orElseGet(() -> topic(subject, topicName, topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).size() + 1)));

                UUID groupId = UUID.nameUUIDFromBytes(("group2.in:APPSC:MOCK09:" + questionId).getBytes(StandardCharsets.UTF_8));
                String sourceRef = "APPSC Group 2 Prelims Mock 09 | " + questionId;
                String correct = row.get("correct").toUpperCase(Locale.ROOT);
                String[] englishOptions = {row.get("option_a_en"), row.get("option_b_en"), row.get("option_c_en"), row.get("option_d_en")};
                String[] teluguOptions = {row.get("option_a_te"), row.get("option_b_te"), row.get("option_c_te"), row.get("option_d_te")};

                english.add(upsertMock09Question(admin, subject, topic, groupId, sourceRef, "en", row.get("question_en"), englishOptions, correct,
                        row.get("explanation_en"), row.get("difficulty")));
                telugu.add(upsertMock09Question(admin, subject, topic, groupId, sourceRef, "te", row.get("question_te"), teluguOptions, correct,
                        row.get("explanation_te"), row.get("difficulty")));
                questionIndex++;
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Could not load the supplied APPSC Mock 09 paper", ex);
        }

        if (questionIndex != 150) throw new IllegalStateException("APPSC Mock 09 must contain exactly 150 questions; found " + questionIndex);
        TestSeries series = testSeriesRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(course.getId()).stream()
                .filter(s -> s.getTitle().equals("Full-length Screening Mocks") || s.getTitle().equals("APPSC Group 2 mock tests"))
                .findFirst().orElseGet(() -> series(course, "APPSC Group 2 mock tests", 20));
        series.setPublished(true);
        testSeriesRepository.save(series);
        linkMock09(course, series, "APPSC Group 2 Screening Mock 09 · English", english);
        linkMock09(course, series, "APPSC Group 2 Screening Mock 09 · తెలుగు", telugu);
    }

    /** Seeds ten full-length papers, with each English question linked to its Telugu counterpart. */
    private void seedAppscMockPapers(User admin) {
        Course course = courseRepository.findByCodeIgnoreCase("APPSC-G2-PRELIMS")
                .filter(c -> c.getDeletedAt() == null).orElse(null);
        if (course == null) return;

        seededPaperQuestionCache.clear();
        questionRepository.findBySourceRefStartingWithAndDeletedAtIsNull("group2.in APPSC Mock Test ").forEach(q ->
                seededPaperQuestionCache.put(q.getSourceRef() + ":" + q.getLanguage(), q));

        Map<String, String> subjectNames = Map.of(
                "IH", "Indian History", "GEO", "Geography", "SOC", "Indian Society",
                "CA", "Current Affairs", "MA", "Mental Ability");
        Map<String, Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId())
                .stream().collect(java.util.stream.Collectors.toMap(Subject::getName, s -> s));
        subjects.computeIfAbsent("Indian Society", ignored -> subject(course, "Indian Society", "#8B6FA8", 8));
        TestSeries series = testSeriesRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(course.getId()).stream()
                .filter(s -> s.getTitle().equals("Full-length Screening Mocks") || s.getTitle().equals("APPSC Group 2 mock tests"))
                .findFirst().orElseGet(() -> series(course, "APPSC Group 2 mock tests", 20));
        series.setTitle("APPSC Group 2 mock tests");
        series.setPublished(true);
        testSeriesRepository.save(series);

        for (int paper = 1; paper <= 10; paper++) {
            List<Question> english = new ArrayList<>();
            Map<String, Topic> topicCache = new HashMap<>();
            Map<String, Integer> sectionCounts = new HashMap<>();
            int questionIndex = 0;
            String resource = "seed-data/papers/group2_prelims_mock%02d_source.csv".formatted(paper);
            try (Reader reader = new InputStreamReader(new ClassPathResource(resource).getInputStream(), StandardCharsets.UTF_8);
                 CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setTrim(true).build().parse(reader)) {
                for (CSVRecord row : parser) {
                    String questionId = row.get("question_id");
                    String section = row.get("section");
                    Subject subject = subjects.get(subjectNames.get(section));
                    if (subject == null) throw new IllegalStateException("Mock %02d is missing APPSC subject for section %s".formatted(paper, section));
                    sectionCounts.merge(section, 1, Integer::sum);

                    String topicName = row.get("subtopic");
                    String topicKey = subject.getId() + ":" + topicName.toLowerCase(Locale.ROOT);
                    Topic topic = topicCache.computeIfAbsent(topicKey, ignored ->
                            topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).stream()
                                    .filter(t -> t.getName().equalsIgnoreCase(topicName)).findFirst()
                                    .orElseGet(() -> topic(subject, topicName, topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).size() + 1)));

                    UUID groupId = UUID.nameUUIDFromBytes(("group2.in:APPSC:MOCK:%02d:".formatted(paper) + questionId).getBytes(StandardCharsets.UTF_8));
                    String sourceRef = "group2.in APPSC Mock Test %d | %s".formatted(paper, questionId);
                    String correct = row.get("correct").toUpperCase(Locale.ROOT);
                    String[] englishOptions = {row.get("option_a_en"), row.get("option_b_en"), row.get("option_c_en"), row.get("option_d_en")};
                    String[] teluguOptions = {row.get("option_a_te"), row.get("option_b_te"), row.get("option_c_te"), row.get("option_d_te")};
                    english.add(upsertMock09Question(admin, subject, topic, groupId, sourceRef, "en", row.get("question_en"), englishOptions,
                            correct, row.get("explanation_en"), row.get("difficulty")));
                    upsertMock09Question(admin, subject, topic, groupId, sourceRef, "te", row.get("question_te"), teluguOptions,
                            correct, row.get("explanation_te"), row.get("difficulty"));
                    questionIndex++;
                }
            } catch (Exception ex) {
                throw new IllegalStateException("Could not load APPSC Mock Test %d".formatted(paper), ex);
            }
            if (questionIndex != 150 || sectionCounts.size() != 5 || sectionCounts.values().stream().anyMatch(n -> n != 30)) {
                throw new IllegalStateException("APPSC Mock Test %d must contain 150 questions across five 30-question sections; found %d questions and %s".formatted(paper, questionIndex, sectionCounts));
            }
            linkFullMock(course, series, "Mock Test %d".formatted(paper), english,
                    "150 questions · 150 minutes · English and Telugu shown together · +1 / −0.33 marking.");
        }

        Instant now = Instant.now();
        mockTestRepository.findByCourseIdAndDeletedAtIsNullOrderByCreatedAtAsc(course.getId()).stream()
                .filter(t -> t.getTitle().startsWith("APPSC Group 2 Screening Mock 09 ·")
                        || t.getTitle().startsWith("APPSC Group 2 Screening Mock 10 ·"))
                .forEach(t -> {
                    t.setPublished(false);
                    t.setDeletedAt(now);
                    t.setUpdatedAt(now);
                    mockTestRepository.save(t);
                });
    }

    /** Adds a second, English-language full mock from the included APPSC question bank. */
    private void seedAppscMock10(User admin) {
        Course course = courseRepository.findByCodeIgnoreCase("APPSC-G2-PRELIMS")
                .filter(c -> c.getDeletedAt() == null).orElse(null);
        if (course == null) return;

        Map<String, String> subjectNames = Map.of(
                "IH", "Indian History", "GEO", "Geography", "SOC", "Indian Society",
                "CA", "Current Affairs", "MA", "Mental Ability");
        Map<String, Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId())
                .stream().collect(java.util.stream.Collectors.toMap(Subject::getName, s -> s));
        List<Question> questions = new ArrayList<>();
        Map<String, Topic> topicCache = new HashMap<>();
        int questionIndex = 0;

        try (Reader reader = new InputStreamReader(new ClassPathResource("seed-data/group2_prelims_mock10_source.csv").getInputStream(), StandardCharsets.UTF_8);
             CSVParser parser = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setTrim(true).build().parse(reader)) {
            for (CSVRecord row : parser) {
                String section = row.get("section");
                Subject subject = subjects.get(subjectNames.get(section));
                if (subject == null) throw new IllegalStateException("Mock 10 is missing APPSC subject for section " + section);

                String topicName = row.get("subtopic");
                String topicKey = subject.getId() + ":" + topicName.toLowerCase(Locale.ROOT);
                Topic topic = topicCache.computeIfAbsent(topicKey, ignored ->
                        topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).stream()
                                .filter(t -> t.getName().equalsIgnoreCase(topicName)).findFirst()
                                .orElseGet(() -> topic(subject, topicName, topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).size() + 1)));

                UUID groupId = UUID.nameUUIDFromBytes(("group2.in:APPSC:MOCK10:" + row.get("question_id")).getBytes(StandardCharsets.UTF_8));
                String sourceRef = "APPSC Group 2 Prelims Mock 10 | " + row.get("question_id");
                String[] options = {row.get("option_a_en"), row.get("option_b_en"), row.get("option_c_en"), row.get("option_d_en")};
                questions.add(upsertMock09Question(admin, subject, topic, groupId, sourceRef, "en", row.get("question_en"), options,
                        row.get("correct").toUpperCase(Locale.ROOT), row.get("explanation_en"), row.get("difficulty")));
                questionIndex++;
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Could not load APPSC Mock 10", ex);
        }

        if (questionIndex != 150) throw new IllegalStateException("APPSC Mock 10 must contain exactly 150 questions; found " + questionIndex);
        TestSeries series = testSeriesRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(course.getId()).stream()
                .filter(s -> s.getTitle().equals("Full-length Screening Mocks"))
                .findFirst().orElseGet(() -> series(course, "Full-length Screening Mocks", 20));
        series.setPublished(true);
        testSeriesRepository.save(series);
        linkFullMock(course, series, "APPSC Group 2 Screening Mock 10 · English", questions,
                "150-question English practice paper from the included APPSC Group 2 question bank. 150 minutes, one mark per correct answer and one-third negative marking.");
    }

    private Question upsertMock09Question(User admin, Subject subject, Topic topic, UUID groupId, String sourceRef,
                                           String language, String text, String[] options, String correct,
                                           String explanation, String difficulty) {
        String storedSourceRef = sourceRef + " | Supplied paper";
        Question q = seededPaperQuestionCache.get(storedSourceRef + ":" + language);
        if (q == null) {
            q = new Question();
            q.setCreatedBy(admin.getId());
            for (int i = 0; i < options.length; i++) {
                QuestionOption option = new QuestionOption();
                option.setQuestion(q);
                option.setOptionKey(String.valueOf((char) ('A' + i)));
                option.setOptionText(options[i]);
                option.setCorrect(option.getOptionKey().equals(correct));
                option.setSortOrder(i);
                q.getOptions().add(option);
            }
        }
        q.setQuestionGroupId(groupId);
        q.setSubjectId(subject.getId());
        q.setTopicId(topic.getId());
        q.setLanguage(language);
        q.setQuestionText(text);
        q.setDifficulty(Difficulty.valueOf(difficulty.toUpperCase(Locale.ROOT)));
        q.setMarks(BigDecimal.ONE);
        q.setNegativeMarks(new BigDecimal("0.33"));
        q.setSourceRef(storedSourceRef);
        q.setExplanation(explanation);
        q.setStatus(QuestionStatus.APPROVED);
        q.setReviewedBy(admin.getId());
        q.setReviewedAt(Instant.now());
        q.setUpdatedBy(admin.getId());
        q.setUpdatedAt(Instant.now());
        Question saved = questionRepository.save(q);
        seededPaperQuestionCache.put(storedSourceRef + ":" + language, saved);
        return saved;
    }

    private void linkMock09(Course course, TestSeries series, String title, List<Question> questions) {
        linkFullMock(course, series, title, questions,
                "150-question APPSC Group 2 screening mock based on the supplied Mock 09 paper. 150 minutes, one mark per correct answer and one-third negative marking.");
    }

    private void linkFullMock(Course course, TestSeries series, String title, List<Question> questions, String description) {
        MockTest mock = mockTestRepository.findByCourseIdAndDeletedAtIsNullOrderByCreatedAtAsc(course.getId()).stream()
                .filter(t -> t.getTitle().equals(title)).findFirst().orElse(null);
        if (mock == null) {
            mock = test(course, series, title, description,
                    150, 150, "1.00", "0.33", false, false, 0);
        } else {
            mock.setTestSeriesId(series.getId());
            mock.setQuestionCount(150);
            mock.setDurationMinutes(150);
            mock.setMarksPerCorrect(BigDecimal.ONE);
            mock.setNegativeMarks(new BigDecimal("0.33"));
            mock.setRandomizeQuestions(false);
            mock.setRandomizeOptions(false);
            mock.setPublished(true);
            mock.setUpdatedAt(Instant.now());
            mockTestRepository.saveAndFlush(mock);
            jdbc.update("delete from mock_test_questions where mock_test_id = ?", mock.getId());
        }
        link(mock, questions);
    }

    private User ensureUser(String fullName, String displayNameSource, String phone, String email, String rawPassword, String roleName) {
        Optional<User> existing = userRepository.findByEmailIgnoreCase(email.toLowerCase());
        if (existing.isPresent()) {
            User found = existing.get();
            if (found.getDisplayName() == null || found.getDisplayName().contains("@")) {
                String[] nameParts = fullName.trim().split("\\s+");
                found.setDisplayName(nameParts.length > 1 ? nameParts[0] + " " + nameParts[nameParts.length - 1].substring(0, 1).toUpperCase() + "." : nameParts[0]);
                userRepository.save(found);
            }
            return found;
        }
        Role role = roleRepository.findByName(roleName).orElseThrow(() -> new IllegalStateException("Missing role " + roleName));
        User u = new User();
        u.setFullName(fullName);
        String[] parts = displayNameSource.split("\\s+");
        u.setDisplayName(parts.length > 1 ? parts[0] + " " + parts[parts.length - 1].substring(0, 1).toUpperCase() + "." : parts[0]);
        u.setEmail(email.toLowerCase());
        u.setPhone(phone);
        u.setPasswordHash(passwordEncoder.encode(rawPassword));
        u.setEmailVerified(true);
        u.setPhoneVerified(true);
        u.setEnabled(true);
        u.setAccountNonLocked(true);
        u.getRoles().add(role);
        u.setCreatedAt(Instant.now());
        u.setUpdatedAt(Instant.now());
        return userRepository.save(u);
    }

    // ---------- catalogue helpers ----------

    private Examination exam(String code, String name, String description) {
        Examination e = new Examination();
        e.setCode(code);
        e.setName(name);
        e.setDescription(description);
        e.setActive(true);
        return examinationRepository.saveAndFlush(e);
    }

    private Course course(Examination exam, UUID actorId, String code, String slug, String name, String level, String price, int days, String summary, String description, boolean featured, String badge, List<String> highlights, int sort) {
        Course c = new Course();
        c.setExaminationId(exam.getId());
        c.setCode(code);
        c.setSlug(slug);
        c.setName(name);
        c.setLevel(level);
        c.setSummary(summary);
        c.setDescription(description);
        c.setPrice(new BigDecimal(price));
        if ("499".equals(price)) c.setOriginalPrice(new BigDecimal("999"));
        else if ("799".equals(price)) c.setOriginalPrice(new BigDecimal("1799"));
        c.setAccessDays(days);
        c.setLifetimeAccess(false);
        c.setPurchaseEnabled(true);
        c.setPublished(true);
        c.setFeatured(featured);
        c.setBadge(badge);
        c.setHighlights(highlights);
        c.setSortOrder(sort);
        courseRepository.saveAndFlush(c);
        CoursePricingHistory h = new CoursePricingHistory();
        h.setCourseId(c.getId());
        h.setPrice(c.getPrice());
        h.setAccessDays(days);
        h.setLifetimeAccess(false);
        h.setChangedBy(actorId);
        h.setNote("Initial price (seed)");
        pricingHistoryRepository.save(h);
        return c;
    }

    private Subject subject(Course c, String name, String color, int order) {
        Subject s = new Subject();
        s.setCourseId(c.getId());
        s.setName(name);
        s.setColor(color);
        s.setSortOrder(order);
        return subjectRepository.saveAndFlush(s);
    }

    private Topic topic(Subject s, String name, int order) {
        Topic t = new Topic();
        t.setSubjectId(s.getId());
        t.setName(name);
        t.setSortOrder(order);
        return topicRepository.saveAndFlush(t);
    }

    private TestSeries series(Course c, String title, int order) {
        TestSeries s = new TestSeries();
        s.setCourseId(c.getId());
        s.setTitle(title);
        s.setPublished(true);
        s.setSortOrder(order);
        return testSeriesRepository.saveAndFlush(s);
    }

    private MockTest test(Course c, TestSeries series, String title, String description, int duration, int questionCount, String marks, String negative, boolean randomQuestions, boolean randomOptions, int maxAttempts) {
        MockTest t = new MockTest();
        t.setCourseId(c.getId());
        t.setTestSeriesId(series == null ? null : series.getId());
        t.setTitle(title);
        t.setDescription(description);
        t.setDurationMinutes(duration);
        t.setQuestionCount(questionCount);
        t.setMarksPerCorrect(new BigDecimal(marks));
        t.setNegativeMarks(new BigDecimal(negative));
        t.setRandomizeQuestions(randomQuestions);
        t.setRandomizeOptions(randomOptions);
        t.setMaxAttempts(maxAttempts);
        t.setPublished(true);
        return mockTestRepository.saveAndFlush(t);
    }

    private void link(MockTest test, List<Question> questions) {
        int order = 0;
        for (Question q : questions) {
            jdbc.update("insert into mock_test_questions(mock_test_id, question_id, sort_order) values (?, ?, ?)", test.getId(), q.getId(), order++);
        }
    }

    private Question question(Subject subject, Topic topic, UUID groupId, String lang, String text, String[] options, int correctIndex, Difficulty difficulty, String explanation, String source) {
        Question q = new Question();
        q.setQuestionGroupId(groupId == null ? UUID.randomUUID() : groupId);
        q.setSubjectId(subject.getId());
        q.setTopicId(topic == null ? null : topic.getId());
        q.setLanguage(lang);
        q.setQuestionText(text);
        q.setQuestionImageUrl(null);
        q.setDifficulty(difficulty);
        q.setMarks(BigDecimal.ONE);
        q.setNegativeMarks(new BigDecimal("0.25"));
        q.setSourceRef(source);
        q.setExplanation(explanation);
        q.setStatus(QuestionStatus.APPROVED);
        q.setCurrentVersion(1);
        q.setCreatedAt(Instant.now());
        q.setUpdatedAt(Instant.now());
        List<QuestionOption> opts = new ArrayList<>();
        for (int i = 0; i < options.length; i++) {
            QuestionOption o = new QuestionOption();
            o.setQuestion(q);
            o.setOptionKey(String.valueOf((char) ('A' + i)));
            o.setOptionText(options[i]);
            o.setCorrect(i == correctIndex);
            o.setSortOrder(i);
            opts.add(o);
        }
        q.getOptions().addAll(opts);
        q.setReviewedAt(Instant.now());
        return questionRepository.saveAndFlush(q);
    }

    // ---------- catalogue ----------

    private void seedCatalogue(User admin) {
        Examination appsc = exam("APPSC-G2", "APPSC Group 2", "Andhra Pradesh Public Service Commission Group 2 services examination — Prelims and Mains preparation.");

        Course appscPrelims = course(appsc, admin.getId(), "APPSC-G2-PRELIMS", "appsc-group-2-prelims", "APPSC Group 2 — Prelims", "PRELIMS", "499", 365,
                "Full-length prelims mocks, subject-wise practice and bilingual explanations for APPSC Group 2.",
                "A focused prelims preparation course covering General Studies, Indian History, Indian Polity, Indian Economy, Geography, Current Affairs and Mental Ability. Each mock test mirrors the objective pattern with negative marking, question-wise timing and detailed analytics.",
                true, "Most popular",
                List.of("Full-length prelims mock tests", "Subject-wise practice sets", "AI explanations in English and Telugu", "Time and accuracy analytics"), 1);
        Course appscMains = course(appsc, admin.getId(), "APPSC-G2-MAINS", "appsc-group-2-mains", "APPSC Group 2 — Mains", "MAINS", "499", 365,
                "Mains objective practice on governance, constitution and Andhra Pradesh administration.",
                "Build mains-level clarity with objective practice on constitutional bodies, governance, Andhra Pradesh administration and current policy. Detailed explanations help you connect facts with analytical writing.",
                false, null, List.of("Mains-pattern objective practice", "Governance and constitution focus", "Andhra Pradesh specific questions", "Model explanations"), 2);
        Course appscComplete = course(appsc, admin.getId(), "APPSC-G2-COMPLETE", "appsc-group-2-complete", "APPSC Group 2 — Complete Preparation", "COMPLETE", "799", 365,
                "Prelims plus Mains practice in one complete APPSC Group 2 course, with a full year of access.",
                "Everything in Prelims and Mains, plus integrated grand mock tests, a mixed revision bank and priority support. Choose this if you want a single preparation path from prelims to mains with 12 months of access.",
                true, "Best value", List.of("Prelims + Mains coverage", "Grand mock tests", "12 months of access", "Priority email support"), 3);

        // ===== APPSC Prelims =====
        Subject gs = subject(appscPrelims, "General Studies", "#D95D39", 1);
        Topic science = topic(gs, "Science and Technology", 1);
        Topic environment = topic(gs, "Environment and Ecology", 2);
        Subject history = subject(appscPrelims, "Indian History", "#B7791F", 2);
        Topic modern = topic(history, "Modern Indian History", 1);
        Topic culture = topic(history, "Art and Culture", 2);
        Subject polity = subject(appscPrelims, "Indian Polity", "#1F6F78", 3);
        Topic constitution = topic(polity, "Constitution of India", 1);
        Topic panchayat = topic(polity, "Panchayati Raj", 2);
        Subject economy = subject(appscPrelims, "Indian Economy", "#5B6C8F", 4);
        Topic publicFinance = topic(economy, "Public Finance", 1);
        Topic planning = topic(economy, "Planning and Development", 2);
        Subject geography = subject(appscPrelims, "Geography", "#4F7A4A", 5);
        Topic indiaGeo = topic(geography, "Indian Geography", 1);
        Topic apGeo = topic(geography, "Andhra Pradesh Geography", 2);
        Subject current = subject(appscPrelims, "Current Affairs", "#8C5A9E", 6);
        Topic national = topic(current, "National Affairs", 1);
        Subject mental = subject(appscPrelims, "Mental Ability", "#C05621", 7);
        Topic reasoning = topic(mental, "Series and Coding", 1);
        Topic di = topic(mental, "Data Interpretation", 2);

        List<Question> appscPrelimsQs = new ArrayList<>();
        appscPrelimsQs.add(question(polity, constitution, null, "en", "Which part of the Indian Constitution contains the Directive Principles of State Policy?",
                new String[]{"The Preamble", "Part III", "Part IV", "Part IX"}, 2, Difficulty.EASY,
                "The Directive Principles of State Policy are in Part IV (Articles 36 to 51). Part III contains Fundamental Rights, and Part IX deals with Panchayats. DPSP are not enforceable in courts, but they are fundamental in the governance of the country.", "Indian Polity — M. Laxmikanth"));
        UUID dpspGroup = appscPrelimsQs.get(0).getQuestionGroupId();
        appscPrelimsQs.add(question(polity, constitution, null, "en", "The idea of a Concurrent List in the Indian Constitution is borrowed from the Constitution of which country?",
                new String[]{"United States of America", "Canada", "Ireland", "Australia"}, 1, Difficulty.MEDIUM,
                "The Concurrent List is borrowed from Canada. The Canadian model also inspired the federal structure with a strong Centre. Fundamental Rights came from the USA, DPSP from Ireland, and the concurrent powers idea is a Canadian feature.", "Indian Polity — M. Laxmikanth"));
        appscPrelimsQs.add(question(polity, constitution, null, "en", "Which Article of the Indian Constitution abolishes untouchability?",
                new String[]{"Article 14", "Article 15", "Article 17", "Article 21"}, 2, Difficulty.EASY,
                "Article 17 abolishes untouchability and forbids its practice in any form. Article 14 guarantees equality before law, Article 15 prohibits discrimination, and Article 21 protects life and personal liberty.", "Constitution of India"));
        appscPrelimsQs.add(question(polity, constitution, null, "en", "A Money Bill can be introduced only in which House of Parliament?",
                new String[]{"Rajya Sabha", "Lok Sabha", "Either House", "A joint sitting of both Houses"}, 1, Difficulty.EASY,
                "A Money Bill can be introduced only in the Lok Sabha, and only on the recommendation of the President. The Rajya Sabha can make recommendations within 14 days, but it cannot reject or amend a Money Bill.", "Constitution of India — Article 110"));
        UUID moneyGroup = appscPrelimsQs.get(3).getQuestionGroupId();
        appscPrelimsQs.add(question(polity, panchayat, null, "en", "Which Constitutional Amendment introduced the Panchayati Raj system as a constitutional requirement?",
                new String[]{"42nd Amendment", "44th Amendment", "73rd Amendment", "86th Amendment"}, 2, Difficulty.MEDIUM,
                "The 73rd Constitutional Amendment Act, 1992 added Part IX and the Eleventh Schedule, giving constitutional status to Panchayati Raj institutions. The 74th Amendment did the same for urban local bodies.", "Constitution (73rd Amendment) Act, 1992"));
        UUID panchayatGroup = appscPrelimsQs.get(4).getQuestionGroupId();
        appscPrelimsQs.add(question(polity, constitution, null, "en", "President's Rule in a State is imposed under which Article of the Constitution?",
                new String[]{"Article 352", "Article 356", "Article 360", "Article 365"}, 1, Difficulty.EASY,
                "President's Rule is imposed under Article 356 when the constitutional machinery in a State fails. Article 352 deals with a national emergency, Article 360 with a financial emergency, and Article 365 deals with failure to comply with Union directions.", "Constitution of India"));
        appscPrelimsQs.add(question(polity, constitution, null, "en", "Who is the ex-officio Chairman of the Rajya Sabha?",
                new String[]{"The President", "The Vice-President", "The Speaker of the Lok Sabha", "The Prime Minister"}, 1, Difficulty.EASY,
                "The Vice-President of India is the ex-officio Chairman of the Rajya Sabha. The Speaker presides over the Lok Sabha, and the President is not a member of either House.", "Constitution of India — Article 64"));
        UUID chairmanGroup = appscPrelimsQs.get(6).getQuestionGroupId();

        appscPrelimsQs.add(question(history, modern, null, "en", "Who founded the Arya Samaj in 1875?",
                new String[]{"Raja Ram Mohan Roy", "Swami Dayanand Saraswati", "Ishwar Chandra Vidyasagar", "Annie Besant"}, 1, Difficulty.MEDIUM,
                "Swami Dayanand Saraswati founded the Arya Samaj in Bombay in 1875. The movement gave the slogan 'Back to the Vedas' and campaigned against caste rigidities and child marriage while supporting widow remarriage and education.", "Modern Indian History — Spectrum"));
        appscPrelimsQs.add(question(history, modern, null, "en", "The partition of Bengal announced by Lord Curzon took effect in which year?",
                new String[]{"1905", "1911", "1919", "1935"}, 0, Difficulty.EASY,
                "The partition of Bengal took effect in 1905. It triggered the Swadeshi and Boycott movements. The partition was annulled in 1911 at the Delhi Durbar.", "Modern Indian History — Spectrum"));
        appscPrelimsQs.add(question(history, modern, null, "en", "Which session of the Indian National Congress adopted the Purna Swaraj resolution?",
                new String[]{"Lucknow Session, 1916", "Nagpur Session, 1920", "Lahore Session, 1929", "Karachi Session, 1931"}, 2, Difficulty.MEDIUM,
                "The Lahore Session of the Congress in December 1929 adopted the Purna Swaraj resolution under the presidency of Jawaharlal Nehru. 26 January 1930 was declared the first Independence Day.", "Modern Indian History — Spectrum"));
        appscPrelimsQs.add(question(history, modern, null, "en", "The Champaran Satyagraha of 1917 was launched against which system?",
                new String[]{"Ryotwari settlement", "Tinkathia system", "Zamindari system", "Mahalwari settlement"}, 1, Difficulty.HARD,
                "The Champaran Satyagraha was launched against the Tinkathia system, which forced tenants to grow indigo on three-twentieths (3/20) of their land for European planters. It was Gandhi's first civil disobedience movement in India.", "Modern Indian History — Spectrum"));
        appscPrelimsQs.add(question(history, modern, null, "en", "Who was the first Governor-General of independent India?",
                new String[]{"C. Rajagopalachari", "Lord Mountbatten", "Lord Wavell", "Dr. Rajendra Prasad"}, 1, Difficulty.MEDIUM,
                "Lord Mountbatten was the first Governor-General of independent India (1947–48). C. Rajagopalachari was the first and only Indian Governor-General. Dr. Rajendra Prasad was the first President.", "Modern Indian History — Spectrum"));

        appscPrelimsQs.add(question(economy, publicFinance, null, "en", "Which institution decides the repo rate in India?",
                new String[]{"Ministry of Finance", "Monetary Policy Committee of the RBI", "SEBI", "NITI Aayog"}, 1, Difficulty.EASY,
                "The Monetary Policy Committee (MPC) of the Reserve Bank of India decides the repo rate. The MPC has six members and works under a flexible inflation targeting framework of 4% CPI inflation with a tolerance of plus or minus 2%.", "RBI — Monetary Policy Framework"));
        appscPrelimsQs.add(question(economy, publicFinance, null, "en", "The Goods and Services Tax (GST) was implemented in India from which date?",
                new String[]{"1 April 2016", "1 July 2017", "1 April 2017", "1 January 2018"}, 1, Difficulty.EASY,
                "GST came into force on 1 July 2017 through the 101st Constitutional Amendment Act, 2016. It replaced several indirect taxes with a destination-based tax on goods and services.", "GST Council"));
        appscPrelimsQs.add(question(economy, publicFinance, null, "en", "Which of the following is NOT a direct tax?",
                new String[]{"Income tax", "Corporate tax", "GST", "Capital gains tax"}, 2, Difficulty.EASY,
                "GST is an indirect tax because its burden can be passed on to the consumer. Income tax, corporate tax and capital gains tax are direct taxes levied on income or gains of the taxpayer.", "Indian Economy — Ramesh Singh"));
        appscPrelimsQs.add(question(economy, planning, null, "en", "The Reserve Bank of India was nationalised in which year?",
                new String[]{"1935", "1947", "1949", "1955"}, 2, Difficulty.MEDIUM,
                "The RBI was established on 1 April 1935 and nationalised on 1 January 1949. The State Bank of India was created from the Imperial Bank in 1955.", "RBI History"));

        appscPrelimsQs.add(question(geography, indiaGeo, null, "en", "Which river is known as the 'Sorrow of Bihar'?",
                new String[]{"Kosi", "Damodar", "Godavari", "Mahanadi"}, 0, Difficulty.MEDIUM,
                "The Kosi river is called the 'Sorrow of Bihar' because it frequently changes course and causes floods. The Damodar was historically called the 'Sorrow of Bengal', and the Godavari is known as Dakshina Ganga.", "Indian Geography — NCERT"));
        appscPrelimsQs.add(question(geography, indiaGeo, null, "en", "The Tropic of Cancer does NOT pass through which Indian State?",
                new String[]{"Gujarat", "Rajasthan", "Odisha", "Tripura"}, 2, Difficulty.HARD,
                "The Tropic of Cancer passes through eight States: Gujarat, Rajasthan, Madhya Pradesh, Chhattisgarh, Jharkhand, West Bengal, Tripura and Mizoram. It does not pass through Odisha.", "Indian Geography — NCERT"));
        appscPrelimsQs.add(question(geography, apGeo, null, "en", "Which is the highest peak in the Eastern Ghats?",
                new String[]{"Anamudi", "Doddabetta", "Arma Konda", "Mahendragiri"}, 2, Difficulty.HARD,
                "Arma Konda, also called Jindhagada Peak, is the highest peak in the Eastern Ghats. It is located in the Alluri Sitharama Raju district of Andhra Pradesh and rises to about 1,680 metres. Anamudi is the highest peak in the Western Ghats.", "Andhra Pradesh Geography"));
        appscPrelimsQs.add(question(geography, apGeo, null, "en", "Nagarjuna Sagar Dam is built across which river?",
                new String[]{"Godavari", "Krishna", "Kaveri", "Penna"}, 1, Difficulty.EASY,
                "Nagarjuna Sagar Dam is built across the Krishna river on the border of Nalgonda (Telangana) and Palnadu (Andhra Pradesh). It is one of the largest masonry dams in the world. The Prakasam Barrage is also on the Krishna.", "Andhra Pradesh Geography"));

        // Telugu versions linked to their English originals
        appscPrelimsQs.add(question(polity, constitution, dpspGroup, "te", "భారత రాజ్యాంగంలోని ఏ భాగంలో రాష్ట్ర విధాన సూత్రాలు ఉన్నాయి?",
                new String[]{"ప్రవేశిక", "భాగం III", "భాగం IV", "భాగం IX"}, 2, Difficulty.EASY,
                "రాష్ట్ర విధాన సూత్రాలు (DPSP) రాజ్యాంగంలోని భాగం IV (అనుచ్ఛేదాలు 36–51)లో ఉన్నాయి. భాగం IIIలో మౌలిక హక్కులు ఉన్నాయి; భాగం IX పంచాయతీలకు సంబంధించింది. ఈ సూత్రాలు న్యాయస్థానాల్లో అమలు చేయలేనివి కానీ దేశ పరిపాలనలో ముఖ్యమైనవి.", "భారత రాజ్యాంగం"));
        appscPrelimsQs.add(question(polity, constitution, moneyGroup, "te", "ధన బిల్లును పార్లమెంట్‌లోని ఏ సభలో మాత్రమే ప్రవేశపెట్టవచ్చు?",
                new String[]{"రాజ్యసభ", "లోక్‌సభ", "ఏ సభలోనైనా", "రెండు సభల సంయుక్త సమావేశంలో"}, 1, Difficulty.EASY,
                "ధన బిల్లును లోక్‌సభలో మాత్రమే, రాష్ట్రపతి సిఫారసుతో ప్రవేశపెట్టవచ్చు. రాజ్యసభ 14 రోజుల్లో సూచనలు ఇవ్వగలదు కానీ దానిని తిరస్కరించడం లేదా సవరించడం చేయలేదు.", "భారత రాజ్యాంగం — అనుచ్ఛేదం 110"));
        appscPrelimsQs.add(question(polity, panchayat, panchayatGroup, "te", "పంచాయతీ రాజ్ వ్యవస్థను రాజ్యాంగపరమైన అవసరంగా మార్చిన సవరణ ఏది?",
                new String[]{"42వ సవరణ", "44వ సవరణ", "73వ సవరణ", "86వ సవరణ"}, 2, Difficulty.MEDIUM,
                "73వ రాజ్యాంగ సవరణ చట్టం, 1992 భాగం IX మరియు పదకొండవ షెడ్యూల్‌ను జోడించి పంచాయతీ రాజ్ సంస్థలకు రాజ్యాంగ హోదా ఇచ్చింది. 74వ సవరణ పట్టణ స్థానిక సంస్థలకు సంబంధించింది.", "73వ రాజ్యాంగ సవరణ చట్టం, 1992"));
        appscPrelimsQs.add(question(polity, constitution, chairmanGroup, "te", "రాజ్యసభకు పదవీప్రకారం (ex-officio) ఛైర్మన్ ఎవరు?",
                new String[]{"రాష్ట్రపతి", "ఉపరాష్ట్రపతి", "లోక్‌సభ స్పీకర్", "ప్రధానమంత్రి"}, 1, Difficulty.EASY,
                "భారత ఉపరాష్ట్రపతి రాజ్యసభకు పదవీప్రకారం ఛైర్మన్. లోక్‌సభకు స్పీకర్ నేతృత్వం వహిస్తారు. రాష్ట్రపతి ఏ సభకూ సభ్యుడు కాదు.", "భారత రాష్ట్రాజ్యాంగం — అనుచ్ఛేదం 64"));

        TestSeries prelimsSeries = series(appscPrelims, "Prelims Full-Length Mocks", 1);
        TestSeries subjectSeries = series(appscPrelims, "Subject-Wise Practice", 2);
        List<Question> englishPrelims = appscPrelimsQs.stream().filter(q -> "en".equals(q.getLanguage())).toList();
        MockTest full1 = test(appscPrelims, prelimsSeries, "APPSC Group 2 Prelims Practice Set 01 (20 Questions)",
                "A short practice set for polity, history, economy, geography and mental ability. Use Mock 09 for a full 150-question screening test.",
                25, 0, "1.00", "0.33", true, false, 0);
        link(full1, englishPrelims);
        MockTest full2 = test(appscPrelims, prelimsSeries, "APPSC Group 2 Prelims — Full Mock Test 02 (Speed Set)",
                "A shorter timed set of 10 questions drawn from the full prelims bank. Good for practising exam temperament and negative-marking discipline.",
                15, 10, "1.00", "0.25", true, true, 3);
        link(full2, englishPrelims);
        MockTest polityPractice = test(appscPrelims, subjectSeries, "Indian Polity — Constitution Practice Set",
                "Seven questions on the Constitution, Parliament and Panchayati Raj. No negative marking, so attempt every question.",
                10, 0, "1.00", "0.00", false, false, 0);
        link(polityPractice, englishPrelims.stream().filter(q -> q.getSubjectId().equals(polity.getId())).toList());
        MockTest historySprint = test(appscPrelims, subjectSeries, "Modern Indian History — Sprint Test",
                "Five high-yield questions on the freedom struggle and constitutional development. Ideal for a quick daily revision.",
                8, 0, "1.00", "0.00", true, false, 0);
        link(historySprint, englishPrelims.stream().filter(q -> q.getSubjectId().equals(history.getId())).toList());

        // ===== APPSC Mains =====
        Subject paper1 = subject(appscMains, "Paper 1 — Governance & Constitution", "#1F6F78", 1);
        Topic governance = topic(paper1, "Constitutional Bodies", 1);
        Topic gandhi = topic(paper1, "Governance and Ethics", 2);
        Subject paper2 = subject(appscMains, "Paper 2 — Andhra Pradesh Focus", "#D95D39", 2);
        Topic apAdmin = topic(paper2, "Andhra Pradesh Administration", 1);
        List<Question> mainsQs = new ArrayList<>();
        mainsQs.add(question(paper1, governance, null, "en", "Which Article of the Constitution provides for Public Service Commissions for the Union and the States?",
                new String[]{"Article 315", "Article 320", "Article 324", "Article 338"}, 0, Difficulty.MEDIUM,
                "Article 315 provides that there shall be a Public Service Commission for the Union and a Public Service Commission for each State. Article 320 lists the functions of the commissions, and Article 324 deals with the Election Commission.", "Constitution of India"));
        mainsQs.add(question(paper2, apAdmin, null, "en", "The Andhra Pradesh Reorganisation Act was passed by Parliament in which year?",
                new String[]{"2011", "2013", "2014", "2015"}, 2, Difficulty.MEDIUM,
                "The Andhra Pradesh Reorganisation Act, 2014 was passed by Parliament in February 2014. It created the State of Telangana, with 2 June 2014 as the appointed day. Hyderabad served as the common capital for a period of ten years.", "Andhra Pradesh Reorganisation Act, 2014"));
        mainsQs.add(question(paper1, gandhi, null, "en", "Which of the following Directive Principles is based on Gandhian principles?",
                new String[]{"Uniform Civil Code", "Promotion of cottage industries", "Equal pay for equal work", "Free legal aid"}, 1, Difficulty.MEDIUM,
                "Article 43 directs the State to promote cottage industries on an individual or cooperative basis in rural areas, reflecting Gandhian thought. The Uniform Civil Code (Article 44) and equal pay (Article 39) are socialist or liberal principles, not specifically Gandhian.", "Constitution of India — Part IV"));
        mainsQs.add(question(paper2, apAdmin, null, "en", "The Amaravati capital region of Andhra Pradesh lies on the banks of which river?",
                new String[]{"Godavari", "Krishna", "Penna", "Vamsadhara"}, 1, Difficulty.EASY,
                "Amaravati, the capital city of Andhra Pradesh, is located on the southern bank of the Krishna river in Guntur district (now Palnadu region). The Krishna is the second longest river in peninsular India.", "Andhra Pradesh Geography"));
        mainsQs.add(question(paper1, governance, null, "en", "Which Schedule of the Constitution contains provisions relating to anti-defection?",
                new String[]{"Eighth Schedule", "Ninth Schedule", "Tenth Schedule", "Twelfth Schedule"}, 2, Difficulty.MEDIUM,
                "The Tenth Schedule, added by the 52nd Amendment Act of 1985, contains the anti-defection provisions. It disqualifies a legislator who voluntarily gives up party membership or votes against the party whip.", "Constitution of India"));
        TestSeries mainsSeries = series(appscMains, "Mains Objective Practice", 1);
        MockTest mainsP1 = test(appscMains, mainsSeries, "Mains Paper 1 — Governance & Constitution", "Objective practice for constitutional bodies, ethics and governance.", 10, 0, "2.00", "0.50", false, false, 0);
        link(mainsP1, mainsQs.stream().filter(q -> q.getSubjectId().equals(paper1.getId())).toList());
        MockTest mainsP2 = test(appscMains, mainsSeries, "Mains Paper 2 — Andhra Pradesh Focus", "Objective practice for Andhra Pradesh administration and geography.", 8, 0, "2.00", "0.50", false, false, 0);
        link(mainsP2, mainsQs.stream().filter(q -> q.getSubjectId().equals(paper2.getId())).toList());

        // ===== APPSC Complete =====
        Subject integrated = subject(appscComplete, "Integrated Prelims Practice", "#5B6C8F", 1);
        Topic mixed = topic(integrated, "Mixed Revision", 1);
        List<Question> completeQs = new ArrayList<>();
        completeQs.add(question(integrated, mixed, null, "en", "Which is the largest freshwater lake in India?",
                new String[]{"Chilika Lake", "Wular Lake", "Pulicat Lake", "Vembanad Lake"}, 1, Difficulty.MEDIUM,
                "Wular Lake in Jammu and Kashmir is the largest freshwater lake in India. It was formed by tectonic activity and is fed by the Jhelum river. Chilika is the largest brackish-water lagoon in India.", "Indian Geography — NCERT"));
        completeQs.add(question(integrated, mixed, null, "en", "The term 'fiscal deficit' refers to which of the following?",
                new String[]{"Total expenditure minus total receipts excluding borrowings", "Revenue expenditure minus revenue receipts", "Budget deficit minus interest payments", "Total receipts minus interest payments"}, 0, Difficulty.MEDIUM,
                "Fiscal deficit is the gap between total expenditure and total receipts excluding borrowings. It shows how much the government needs to borrow. Revenue deficit is revenue expenditure minus revenue receipts, and primary deficit is fiscal deficit minus interest payments.", "Indian Economy — Ramesh Singh"));
        completeQs.add(question(integrated, mixed, null, "en", "Who founded the Telugu Desam Party in 1982?",
                new String[]{"N. T. Rama Rao", "K. Chandrashekar Rao", "Marri Chenna Reddy", "Tanguturi Prakasam"}, 0, Difficulty.EASY,
                "N. T. Rama Rao founded the Telugu Desam Party in 1982 and became Chief Minister of Andhra Pradesh in 1983. He was known for welfare schemes and administrative reforms.", "Andhra Pradesh Polity"));
        completeQs.add(question(integrated, mixed, null, "en", "Which vitamin is synthesised in the human skin in the presence of sunlight?",
                new String[]{"Vitamin A", "Vitamin B12", "Vitamin C", "Vitamin D"}, 3, Difficulty.EASY,
                "Vitamin D is synthesised in the skin when it is exposed to ultraviolet-B radiation from sunlight. It is important for calcium absorption and bone health. Vitamin C is water-soluble and must come from the diet.", "General Science — NCERT"));
        completeQs.add(question(integrated, mixed, null, "en", "If RESULT is coded as TGTVNU, how is EXAM coded in the same code?",
                new String[]{"FZBN", "FYBN", "GZBN", "FYBO"}, 1, Difficulty.MEDIUM,
                "Each letter is moved one step forward in the alphabet: R→S, E→F, S→T, U→V, L→M, T→U gives TGTVNU. Applying the same rule to EXAM: E→F, X→Y, A→B, M→N, so the code is FYBN.", "Mental Ability — Coding and Decoding"));
        TestSeries completeSeries = series(appscComplete, "Grand Mock Tests", 1);
        MockTest grand = test(appscComplete, completeSeries, "Complete Preparation — Grand Mock Test 01",
                "A mixed revision test for complete-course students, covering prelims facts and reasoning.", 12, 0, "1.00", "0.25", true, true, 0);
        link(grand, completeQs);


    }

    // ---------- demo purchases, results, coupons ----------

    private void seedDemoCommerce(User admin, User student, User priya, User arjun) {
        Course appscPrelims = courseRepository.findByCodeIgnoreCase("APPSC-G2-PRELIMS").orElse(null);

        if (appscPrelims == null) return;

        if (accessService.find(student.getId(), appscPrelims.getId()).isEmpty()) {
            Purchase p = seedPurchase(student, appscPrelims, "appsc-prelims");
            accessService.grantFromPurchase(student.getId(), appscPrelims, p.getId());
        }
        if (accessService.find(priya.getId(), appscPrelims.getId()).isEmpty()) {
            Purchase p = seedPurchase(priya, appscPrelims, "priya-appsc-prelims");
            accessService.grantFromPurchase(priya.getId(), appscPrelims, p.getId());
        }
        if (accessService.find(arjun.getId(), appscPrelims.getId()).isEmpty()) {
            Purchase p = seedPurchase(arjun, appscPrelims, "arjun-appsc-prelims");
            accessService.grantFromPurchase(arjun.getId(), appscPrelims, p.getId());
        }
        if (resultRepository.count() == 0) {
            MockTest appscFull = mockTestRepository.findByCourseIdAndDeletedAtIsNullOrderByCreatedAtAsc(appscPrelims.getId()).stream().findFirst().orElse(null);
            if (appscFull != null) {
                seedResult(priya, appscPrelims, appscFull, 20, 19, 16, 3, 1, "16.00", "0.99", 15, 20, "84.21", 1210, "Polity", 7, 6, 0, "History", 5, 4, 0, "Economy", 4, 3, 0, "Geography", 4, 3, 1);
                seedResult(arjun, appscPrelims, appscFull, 20, 17, 13, 4, 3, "13.00", "1.32", 12, 20, "76.47", 1490, "Polity", 7, 5, 0, "History", 5, 3, 1, "Economy", 4, 3, 0, "Geography", 4, 2, 2);
            }

        }
        if (couponRepository.findByCodeIgnoreCase("GROUP210").isEmpty()) {
            Coupon c = new Coupon();
            c.setCode("GROUP210");
            c.setDescription("10% off any course, up to ₹100");
            c.setDiscountType(in.group2.exam.common.Enums.DiscountType.PERCENT);
            c.setDiscountValue(new BigDecimal("10"));
            c.setMaxDiscount(new BigDecimal("100"));
            c.setCourseId(null);
            c.setMaxUses(100);
            c.setUsedCount(0);
            c.setPerUserLimit(1);
            c.setValidFrom(Instant.now());
            c.setValidUntil(Instant.now().plus(Duration.ofDays(90)));
            c.setActive(true);
            c.setCreatedBy(admin.getId());
            couponRepository.save(c);
        }
    }

    private Purchase seedPurchase(User user, Course course, String key) {
        Instant now = Instant.now();
        Purchase p = new Purchase();
        p.setUserId(user.getId());
        p.setCourseId(course.getId());
        p.setBaseAmount(course.getPrice());
        p.setDiscountAmount(BigDecimal.ZERO);
        p.setFinalAmount(course.getPrice());
        p.setCurrency(course.getCurrency());
        p.setStatus(in.group2.exam.common.Enums.PurchaseStatus.PAID);
        p.setProvider("seed");
        p.setProviderOrderId("seed_order_" + key);
        p.setProviderPaymentId("seed_pay_" + key);
        p.setAccessStartsAt(now.minus(Duration.ofDays(3)));
        p.setAccessExpiresAt(now.plus(Duration.ofDays(course.getAccessDays() - 3)));
        p.setCreatedAt(now.minus(Duration.ofDays(3)));
        p.setPaidAt(now.minus(Duration.ofDays(3)));
        p.setUpdatedAt(now.minus(Duration.ofDays(3)));
        return purchaseRepository.save(p);
    }

    private void seedResult(User user, Course course, MockTest test, int total, int attempted, int correct, int incorrect, int unanswered,
                            String totalMarks, String negativeMarks, int scoreInt, int maxMarks, String accuracy, int timeTakenSeconds, Object... subjectPairs) {
        Instant now = Instant.now();
        Instant started = now.minus(Duration.ofDays(2));
        TestAttempt attempt = new TestAttempt();
        attempt.setUserId(user.getId());
        attempt.setMockTestId(test.getId());
        attempt.setCourseId(course.getId());
        attempt.setStatus(AttemptStatus.SUBMITTED);
        attempt.setStartedAt(started);
        attempt.setDeadlineAt(started.plus(Duration.ofMinutes(test.getDurationMinutes())));
        attempt.setSubmittedAt(started.plusSeconds(timeTakenSeconds));
        attempt.setLastActivityAt(started.plusSeconds(timeTakenSeconds));
        attempt.setTotalQuestions(total);
        attempt.setMaxMarks(new BigDecimal(maxMarks));
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("testTitle", test.getTitle());
        snap.put("courseName", course.getName());
        snap.put("durationMinutes", test.getDurationMinutes());
        snap.put("marksPerCorrect", test.getMarksPerCorrect());
        snap.put("negativeMarks", test.getNegativeMarks());
        attempt.setTestSnapshot(snap);
        attemptRepository.save(attempt);

        Map<String, Object> subjectBreakdown = new LinkedHashMap<>();
        for (int i = 0; i + 3 < subjectPairs.length; i += 4) {
            String name = String.valueOf(subjectPairs[i]);
            int subTotal = (Integer) subjectPairs[i + 1];
            int subCorrect = (Integer) subjectPairs[i + 2];
            int subUnanswered = (Integer) subjectPairs[i + 3];
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("total", subTotal);
            m.put("correct", subCorrect);
            m.put("incorrect", subTotal - subCorrect - subUnanswered);
            m.put("unanswered", subUnanswered);
            m.put("accuracy", subTotal == 0 ? 0.0 : BigDecimal.valueOf(subCorrect * 100.0 / subTotal).setScale(2, RoundingMode.HALF_UP).doubleValue());
            m.put("timeMs", 60000L * subTotal);
            subjectBreakdown.put(name, m);
        }
        TestResult r = new TestResult();
        r.setAttemptId(attempt.getId());
        r.setUserId(user.getId());
        r.setMockTestId(test.getId());
        r.setCourseId(course.getId());
        r.setTotalQuestions(total);
        r.setAttempted(attempted);
        r.setCorrect(correct);
        r.setIncorrect(incorrect);
        r.setUnanswered(unanswered);
        r.setTotalMarks(new BigDecimal(totalMarks));
        r.setNegativeMarks(new BigDecimal(negativeMarks));
        r.setScore(new BigDecimal(scoreInt).setScale(2, RoundingMode.HALF_UP));
        r.setMaxMarks(new BigDecimal(maxMarks).setScale(2, RoundingMode.HALF_UP));
        r.setAccuracy(new BigDecimal(accuracy));
        r.setTimeTakenSeconds(timeTakenSeconds);
        r.setAvgTimePerQuestionMs(total == 0 ? 0 : (timeTakenSeconds * 1000L) / total);
        r.setSubjectBreakdown(subjectBreakdown);
        r.setTopicBreakdown(new LinkedHashMap<>());
        r.setTimeBreakdown(new LinkedHashMap<>(Map.of("correctMs", 0L, "incorrectMs", 0L, "unansweredMs", 0L, "perQuestion", List.of())));
        r.setCalculatedAt(now.minus(Duration.ofDays(2)).plusSeconds(timeTakenSeconds));
        resultRepository.save(r);
    }

    private void seedAnnouncement(User admin) {
        if (!notificationService.activeAnnouncements().isEmpty()) return;
        Announcement a = new Announcement();
        a.setTitle("Welcome to Group2");
        a.setBody("Your Group 2 preparation starts here. Explore the course catalogue, attempt a full-length mock test, and use the AI study guide to review every answer in English or Telugu.");
        a.setAudienceType(in.group2.exam.common.Enums.AudienceType.ALL);
        a.setActive(true);
        a.setCreatedBy(admin.getId());
        a.setCreatedAt(Instant.now());
        notificationService.publishAnnouncement(a);
    }
}
