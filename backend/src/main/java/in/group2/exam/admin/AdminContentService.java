package in.group2.exam.admin;

import in.group2.exam.admin.AdminDtos.*;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.catalog.*;
import in.group2.exam.catalog.CatalogDtos.TestCard;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.common.Hashing;
import in.group2.exam.question.*;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

import static in.group2.exam.admin.AdminDtos.*;

@Service
@RequiredArgsConstructor
public class AdminContentService {
    private final ExaminationRepository examinationRepository;
    private final CourseRepository courseRepository;
    private final CoursePricingHistoryRepository pricingHistoryRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final TestSeriesRepository testSeriesRepository;
    private final MockTestRepository mockTestRepository;
    private final QuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final in.group2.exam.auth.UserRepository userRepository;
    private final CatalogService catalogService;
    private final AuditService auditService;
    private final QuestionImageService questionImageService;
    private final JdbcTemplate jdbc;

    private static Map<String, Object> details(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) map.put(String.valueOf(pairs[i]), pairs[i + 1]);
        return map;
    }

    private String generateQuestionId() {
        for (int attempt = 0; attempt < 30; attempt++) {
            String candidate = "Q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
            if (!questionRepository.existsBySourceRefIgnoreCase(candidate)) return candidate;
        }
        return "Q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
    }

    private static boolean has(UserPrincipal actor, String authority) {
        return actor.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals(authority));
    }

    // ---------- examinations ----------

    public List<Examination> listExaminations() {
        return examinationRepository.findByDeletedAtIsNullOrderByNameAsc();
    }

    @Transactional
    public Examination createExamination(UserPrincipal actor, ExaminationRequest request) {
        String code = request.code().trim().toUpperCase();
        if (examinationRepository.existsByCodeIgnoreCase(code)) throw ApiException.conflict("EXAM_CODE_IN_USE", "An examination with this code already exists.");
        Examination e = new Examination();
        e.setCode(code);
        e.setName(request.name().trim());
        e.setDescription(request.description());
        e.setActive(request.active());
        e.setCreatedAt(Instant.now());
        e.setUpdatedAt(Instant.now());
        examinationRepository.save(e);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "EXAMINATION", e.getId().toString(), details("code", code, "name", e.getName()));
        return e;
    }

    @Transactional
    public Examination updateExamination(UserPrincipal actor, UUID id, ExaminationRequest request) {
        Examination e = examinationRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("EXAM_NOT_FOUND", "Examination not found."));
        String code = request.code().trim().toUpperCase();
        Optional<Examination> byCode = examinationRepository.findByCodeIgnoreCaseAndDeletedAtIsNull(code);
        if (byCode.isPresent() && !byCode.get().getId().equals(id)) throw ApiException.conflict("EXAM_CODE_IN_USE", "An examination with this code already exists.");
        e.setCode(code);
        e.setName(request.name().trim());
        e.setDescription(request.description());
        e.setActive(request.active());
        e.setUpdatedAt(Instant.now());
        examinationRepository.save(e);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "EXAMINATION", id.toString(), details("code", code, "name", e.getName(), "active", e.isActive()));
        return e;
    }

    @Transactional
    public void archiveExamination(UserPrincipal actor, UUID id) {
        Examination e = examinationRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("EXAM_NOT_FOUND", "Examination not found."));
        if (!courseRepository.findByExaminationIdAndPublishedTrueAndDeletedAtIsNullOrderBySortOrderAsc(id).isEmpty() || courseRepository.findForAdmin(id).size() > 0) {
            throw ApiException.conflict("EXAM_HAS_COURSES", "Archive or move the courses under this examination first.");
        }
        e.setDeletedAt(Instant.now());
        e.setActive(false);
        e.setUpdatedAt(Instant.now());
        examinationRepository.save(e);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "EXAMINATION", id.toString(), details("code", e.getCode()));
    }

    // ---------- courses and pricing ----------

    public List<CatalogDtos.CourseCard> listCourses(UUID examinationId) {
        return courseRepository.findForAdmin(examinationId).stream().map(catalogService::courseCard).toList();
    }

    public List<CoursePricingHistory> pricingHistory(UUID courseId) {
        return pricingHistoryRepository.findByCourseIdOrderByEffectiveFromDesc(courseId);
    }

    private BigDecimal defaultPrice() {
        try {
            return new BigDecimal(catalogService.setting("pricing.defaultPrice", "500")).setScale(2, java.math.RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            return new BigDecimal("500.00");
        }
    }

    private int defaultAccessDays() {
        try {
            return Integer.parseInt(catalogService.setting("pricing.defaultAccessDays", "365"));
        } catch (NumberFormatException ex) {
            return 180;
        }
    }

    private List<String> cleanHighlights(List<String> highlights) {
        if (highlights == null) return new ArrayList<>();
        return highlights.stream().filter(Objects::nonNull).map(String::trim).filter(s -> !s.isBlank())
                .map(s -> s.length() > 160 ? s.substring(0, 160) : s).limit(8).collect(Collectors.toCollection(ArrayList::new));
    }

    private void validateSlug(String slug) {
        if (!slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*")) throw ApiException.badRequest("INVALID_SLUG", "Slug can use lowercase letters, numbers and single hyphens only.");
    }

    private void recordPricing(UUID courseId, BigDecimal price, int accessDays, boolean lifetime, UUID actorId, String note) {
        List<CoursePricingHistory> open = pricingHistoryRepository.findByCourseIdOrderByEffectiveFromDesc(courseId).stream()
                .filter(h -> h.getEffectiveTo() == null).toList();
        Instant now = Instant.now();
        for (CoursePricingHistory h : open) {
            h.setEffectiveTo(now);
            pricingHistoryRepository.save(h);
        }
        CoursePricingHistory h = new CoursePricingHistory();
        h.setCourseId(courseId);
        h.setPrice(price);
        h.setAccessDays(accessDays);
        h.setLifetimeAccess(lifetime);
        h.setChangedBy(actorId);
        h.setNote(note);
        h.setEffectiveFrom(now);
        pricingHistoryRepository.save(h);
    }

    @Transactional
    public CatalogDtos.CourseCard createCourse(UserPrincipal actor, CourseRequest request) {
        Examination exam = examinationRepository.findByIdAndDeletedAtIsNull(request.examinationId()).orElseThrow(() -> ApiException.notFound("EXAM_NOT_FOUND", "Examination not found."));
        String code = request.code().trim().toUpperCase();
        String slug = request.slug().trim().toLowerCase();
        validateSlug(slug);
        if (courseRepository.findByCodeIgnoreCase(code).isPresent()) throw ApiException.conflict("COURSE_CODE_IN_USE", "A course with this code already exists.");
        if (courseRepository.existsBySlug(slug)) throw ApiException.conflict("COURSE_SLUG_IN_USE", "A course with this slug already exists.");
        BigDecimal price = request.price().setScale(2, java.math.RoundingMode.HALF_UP);
        if (!has(actor, "PRICING_MANAGE") && (price.compareTo(defaultPrice()) != 0 || request.accessDays() != defaultAccessDays() || request.lifetimeAccess())) {
            throw ApiException.forbidden("PRICING_PERMISSION_REQUIRED", "You need pricing permission to set a non-default price or access duration.");
        }
        Course c = new Course();
        c.setExaminationId(exam.getId());
        c.setCode(code);
        c.setSlug(slug);
        c.setName(request.name().trim());
        c.setLevel(request.level().trim().toUpperCase());
        c.setSummary(request.summary());
        c.setDescription(request.description());
        c.setPrice(price);
        c.setOriginalPrice(request.originalPrice() == null ? null : request.originalPrice().setScale(2, java.math.RoundingMode.HALF_UP));
        c.setAccessDays(request.accessDays());
        c.setLifetimeAccess(request.lifetimeAccess());
        c.setPurchaseEnabled(request.purchaseEnabled());
        c.setPublished(request.published());
        c.setFeatured(request.featured());
        c.setBadge(request.badge());
        c.setHighlights(cleanHighlights(request.highlights()));
        c.setSortOrder(request.sortOrder());
        c.setCreatedAt(Instant.now());
        c.setUpdatedAt(Instant.now());
        courseRepository.save(c);
        recordPricing(c.getId(), price, c.getAccessDays(), c.isLifetimeAccess(), actor.getId(), "Initial price");
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "COURSE", c.getId().toString(), details("code", code, "name", c.getName(), "price", price, "accessDays", c.getAccessDays(), "lifetime", c.isLifetimeAccess(), "published", c.isPublished()));
        return catalogService.courseCard(c);
    }

    @Transactional
    public CatalogDtos.CourseCard updateCourse(UserPrincipal actor, UUID id, CourseRequest request) {
        Course c = courseRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        Examination exam = examinationRepository.findByIdAndDeletedAtIsNull(request.examinationId()).orElseThrow(() -> ApiException.notFound("EXAM_NOT_FOUND", "Examination not found."));
        String code = request.code().trim().toUpperCase();
        String slug = request.slug().trim().toLowerCase();
        validateSlug(slug);
        courseRepository.findByCodeIgnoreCase(code).filter(other -> !other.getId().equals(id)).ifPresent(other -> { throw ApiException.conflict("COURSE_CODE_IN_USE", "A course with this code already exists."); });
        courseRepository.findBySlugAndDeletedAtIsNull(slug).filter(other -> !other.getId().equals(id)).ifPresent(other -> { throw ApiException.conflict("COURSE_SLUG_IN_USE", "A course with this slug already exists."); });
        BigDecimal newPrice = request.price().setScale(2, java.math.RoundingMode.HALF_UP);
        boolean pricingChanged = newPrice.compareTo(c.getPrice()) != 0 || request.accessDays() != c.getAccessDays() || request.lifetimeAccess() != c.isLifetimeAccess();
        if (pricingChanged && !has(actor, "PRICING_MANAGE")) {
            throw ApiException.forbidden("PRICING_PERMISSION_REQUIRED", "You need pricing permission to change price, access duration or lifetime access.");
        }
        BigDecimal oldPrice = c.getPrice();
        int oldAccessDays = c.getAccessDays();
        boolean oldLifetime = c.isLifetimeAccess();
        c.setExaminationId(exam.getId());
        c.setCode(code);
        c.setSlug(slug);
        c.setName(request.name().trim());
        c.setLevel(request.level().trim().toUpperCase());
        c.setSummary(request.summary());
        c.setDescription(request.description());
        c.setPrice(newPrice);
        if (request.originalPrice() != null) c.setOriginalPrice(request.originalPrice().setScale(2, java.math.RoundingMode.HALF_UP));
        c.setAccessDays(request.accessDays());
        c.setLifetimeAccess(request.lifetimeAccess());
        c.setPurchaseEnabled(request.purchaseEnabled());
        c.setPublished(request.published());
        c.setFeatured(request.featured());
        c.setBadge(request.badge());
        c.setHighlights(cleanHighlights(request.highlights()));
        c.setSortOrder(request.sortOrder());
        c.setUpdatedAt(Instant.now());
        courseRepository.save(c);
        if (pricingChanged) recordPricing(id, newPrice, c.getAccessDays(), c.isLifetimeAccess(), actor.getId(), "Admin update");
        auditService.log(actor.getId(), actor.getEmail(), pricingChanged ? "UPDATE_WITH_PRICING" : "UPDATE", "COURSE", id.toString(),
                details("code", code, "oldPrice", oldPrice, "newPrice", newPrice, "oldAccessDays", oldAccessDays, "newAccessDays", c.getAccessDays(),
                        "oldLifetime", oldLifetime, "newLifetime", c.isLifetimeAccess(), "published", c.isPublished(), "purchaseEnabled", c.isPurchaseEnabled()));
        return catalogService.courseCard(c);
    }

    @Transactional
    public void archiveCourse(UserPrincipal actor, UUID id) {
        Course c = courseRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        c.setDeletedAt(Instant.now());
        c.setPublished(false);
        c.setPurchaseEnabled(false);
        c.setUpdatedAt(Instant.now());
        courseRepository.save(c);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "COURSE", id.toString(), details("code", c.getCode(), "name", c.getName()));
    }

    // ---------- subjects and topics ----------

    public List<Subject> listSubjects(UUID courseId) {
        return subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(courseId);
    }

    @Transactional
    public Subject createSubject(UserPrincipal actor, SubjectRequest request) {
        Course course = courseRepository.findByIdAndDeletedAtIsNull(request.courseId()).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        String name = request.name().trim();
        if (subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId()).stream().anyMatch(s -> s.getName().equalsIgnoreCase(name))) {
            throw ApiException.conflict("SUBJECT_EXISTS", "This course already has a subject with that name.");
        }
        Subject s = new Subject();
        s.setCourseId(course.getId());
        s.setName(name);
        s.setDescription(request.description());
        s.setColor(request.color() == null || request.color().isBlank() ? "#D95D39" : request.color());
        s.setSortOrder(request.sortOrder());
        s.setCreatedAt(Instant.now());
        s.setUpdatedAt(Instant.now());
        subjectRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "SUBJECT", s.getId().toString(), details("name", name, "courseId", course.getId()));
        return s;
    }

    @Transactional
    public Subject updateSubject(UserPrincipal actor, UUID id, SubjectRequest request) {
        Subject s = subjectRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("SUBJECT_NOT_FOUND", "Subject not found."));
        String name = request.name().trim();
        if (subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(s.getCourseId()).stream()
                .anyMatch(other -> !other.getId().equals(id) && other.getName().equalsIgnoreCase(name))) {
            throw ApiException.conflict("SUBJECT_EXISTS", "This course already has a subject with that name.");
        }
        s.setName(name);
        s.setDescription(request.description());
        s.setColor(request.color() == null || request.color().isBlank() ? s.getColor() : request.color());
        s.setSortOrder(request.sortOrder());
        s.setUpdatedAt(Instant.now());
        subjectRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "SUBJECT", id.toString(), details("name", name));
        return s;
    }

    @Transactional
    public void archiveSubject(UserPrincipal actor, UUID id) {
        Subject s = subjectRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("SUBJECT_NOT_FOUND", "Subject not found."));
        if (questionRepository.countBySubjectIdAndDeletedAtIsNull(id) > 0) {
            throw ApiException.conflict("SUBJECT_HAS_QUESTIONS", "Archive or move the questions in this subject first. Historical results are preserved separately.");
        }
        s.setDeletedAt(Instant.now());
        s.setUpdatedAt(Instant.now());
        subjectRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "SUBJECT", id.toString(), details("name", s.getName()));
    }

    public List<Topic> listTopics(UUID subjectId) {
        return topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subjectId);
    }

    @Transactional
    public Topic createTopic(UserPrincipal actor, TopicRequest request) {
        Subject subject = subjectRepository.findByIdAndDeletedAtIsNull(request.subjectId()).orElseThrow(() -> ApiException.notFound("SUBJECT_NOT_FOUND", "Subject not found."));
        String name = request.name().trim();
        if (topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(subject.getId()).stream().anyMatch(t -> t.getName().equalsIgnoreCase(name))) {
            throw ApiException.conflict("TOPIC_EXISTS", "This subject already has a topic with that name.");
        }
        Topic t = new Topic();
        t.setSubjectId(subject.getId());
        t.setName(name);
        t.setSortOrder(request.sortOrder());
        t.setCreatedAt(Instant.now());
        topicRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "TOPIC", t.getId().toString(), details("name", name, "subjectId", subject.getId()));
        return t;
    }

    @Transactional
    public Topic updateTopic(UserPrincipal actor, UUID id, TopicRequest request) {
        Topic t = topicRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TOPIC_NOT_FOUND", "Topic not found."));
        String name = request.name().trim();
        if (topicRepository.findBySubjectIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(t.getSubjectId()).stream()
                .anyMatch(other -> !other.getId().equals(id) && other.getName().equalsIgnoreCase(name))) {
            throw ApiException.conflict("TOPIC_EXISTS", "This subject already has a topic with that name.");
        }
        t.setName(name);
        t.setSortOrder(request.sortOrder());
        topicRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "TOPIC", id.toString(), details("name", name));
        return t;
    }

    @Transactional
    public void archiveTopic(UserPrincipal actor, UUID id) {
        Topic t = topicRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TOPIC_NOT_FOUND", "Topic not found."));
        if (questionRepository.countByTopicIdAndDeletedAtIsNull(id) > 0) {
            throw ApiException.conflict("TOPIC_HAS_QUESTIONS", "This topic is used by questions. Move those questions to another topic first.");
        }
        t.setDeletedAt(Instant.now());
        topicRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "TOPIC", id.toString(), details("name", t.getName()));
    }

    // ---------- test series and mock tests ----------

    public List<TestSeries> listTestSeries(UUID courseId) {
        return testSeriesRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAsc(courseId);
    }

    @Transactional
    public TestSeries createTestSeries(UserPrincipal actor, TestSeriesRequest request) {
        Course course = courseRepository.findByIdAndDeletedAtIsNull(request.courseId()).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        TestSeries s = new TestSeries();
        s.setCourseId(course.getId());
        s.setTitle(request.title().trim());
        s.setDescription(request.description());
        s.setPublished(request.published());
        s.setSortOrder(request.sortOrder());
        s.setCreatedAt(Instant.now());
        s.setUpdatedAt(Instant.now());
        testSeriesRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "TEST_SERIES", s.getId().toString(), details("title", s.getTitle(), "courseId", course.getId()));
        return s;
    }

    @Transactional
    public TestSeries updateTestSeries(UserPrincipal actor, UUID id, TestSeriesRequest request) {
        TestSeries s = testSeriesRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TEST_SERIES_NOT_FOUND", "Test series not found."));
        s.setTitle(request.title().trim());
        s.setDescription(request.description());
        s.setPublished(request.published());
        s.setSortOrder(request.sortOrder());
        s.setUpdatedAt(Instant.now());
        testSeriesRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "TEST_SERIES", id.toString(), details("title", s.getTitle(), "published", s.isPublished()));
        return s;
    }

    @Transactional
    public void archiveTestSeries(UserPrincipal actor, UUID id) {
        TestSeries s = testSeriesRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TEST_SERIES_NOT_FOUND", "Test series not found."));
        if (!mockTestRepository.findByTestSeriesIdAndDeletedAtIsNull(id).isEmpty()) {
            throw ApiException.conflict("TEST_SERIES_HAS_TESTS", "Move or archive the mock tests in this series first.");
        }
        s.setDeletedAt(Instant.now());
        s.setUpdatedAt(Instant.now());
        testSeriesRepository.save(s);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "TEST_SERIES", id.toString(), details("title", s.getTitle()));
    }

    public List<TestCard> listMockTests(UUID courseId) {
        Map<UUID, String> seriesTitles = testSeriesRepository.findAll().stream().collect(Collectors.toMap(TestSeries::getId, TestSeries::getTitle));
        return mockTestRepository.findForAdmin(courseId).stream().map(t -> {
            int assigned = countAssigned(t.getId());
            return catalogService.testCard(t, t.getTestSeriesId() == null ? null : seriesTitles.get(t.getTestSeriesId()), assigned, 0, false);
        }).toList();
    }

    private int countAssigned(UUID testId) {
        Long value = jdbc.queryForObject("select count(*) from mock_test_questions mtq join questions q on q.id = mtq.question_id where mtq.mock_test_id = ? and q.deleted_at is null and q.status = 'APPROVED'", Long.class, testId);
        return value == null ? 0 : value.intValue();
    }

    private Map<String, Integer> cleanSectionTargets(Course course, Map<String, Integer> raw, int questionCount) {
        Map<String, Integer> cleaned = new LinkedHashMap<>();
        if (raw == null) return cleaned;
        Map<String, Subject> subjects = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(course.getId()).stream()
                .collect(Collectors.toMap(s -> s.getId().toString(), s -> s));
        int total = 0;
        for (Map.Entry<String, Integer> entry : raw.entrySet()) {
            if (entry.getKey() == null || entry.getValue() == null || entry.getValue() <= 0) continue;
            Subject subject = subjects.get(entry.getKey());
            if (subject == null) throw ApiException.badRequest("SECTION_SUBJECT_MISMATCH", "A section target uses a subject that does not belong to this course.");
            cleaned.put(subject.getId().toString(), entry.getValue());
            total += entry.getValue();
        }
        if (questionCount > 0 && total > questionCount) {
            throw ApiException.badRequest("SECTION_TARGETS_EXCEED_TOTAL", "Section targets add up to " + total + " questions, but the test question count is " + questionCount + ".");
        }
        return cleaned;
    }

    private void validateSectionTargets(MockTest t) {
        Map<String, Integer> targets = t.getSectionTargets();
        if (!t.isPublished() || targets == null || targets.isEmpty()) return;
        Map<String, Integer> assignedBySubject = new LinkedHashMap<>();
        for (Map<String, Object> row : jdbc.queryForList("select q.subject_id, count(*) as cnt from mock_test_questions mtq join questions q on q.id = mtq.question_id where mtq.mock_test_id = ? and q.deleted_at is null and q.status = 'APPROVED' group by q.subject_id", t.getId())) {
            assignedBySubject.put(String.valueOf(row.get("subject_id")), ((Number) row.get("cnt")).intValue());
        }
        Map<String, String> names = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(t.getCourseId()).stream()
                .collect(Collectors.toMap(s -> s.getId().toString(), Subject::getName));
        List<String> missing = new ArrayList<>();
        int totalRemaining = 0;
        for (Map.Entry<String, Integer> entry : targets.entrySet()) {
            int have = assignedBySubject.getOrDefault(entry.getKey(), 0);
            int need = entry.getValue() - have;
            if (need > 0) {
                missing.add(names.getOrDefault(entry.getKey(), "Subject") + " " + need);
                totalRemaining += need;
            }
        }
        if (totalRemaining > 0) {
            throw ApiException.conflict("SECTION_TARGET_SHORT", "This test still needs " + totalRemaining + " approved question(s) to meet section targets: " + String.join(", ", missing) + ".");
        }
    }

    private void validateMockTest(MockTest t) {
        if (t.getAvailableFrom() != null && t.getAvailableUntil() != null && !t.getAvailableUntil().isAfter(t.getAvailableFrom())) {
            throw ApiException.badRequest("INVALID_WINDOW", "The test end time must be after the start time.");
        }
        if (t.getTestSeriesId() != null) {
            TestSeries series = testSeriesRepository.findByIdAndDeletedAtIsNull(t.getTestSeriesId()).orElseThrow(() -> ApiException.badRequest("TEST_SERIES_NOT_FOUND", "Selected test series was not found."));
            if (!series.getCourseId().equals(t.getCourseId())) throw ApiException.badRequest("TEST_SERIES_MISMATCH", "The test series belongs to another course.");
        }
        if (t.isPublished()) {
            int assigned = countAssigned(t.getId());
            if (assigned == 0) throw ApiException.conflict("TEST_NEEDS_QUESTIONS", "Assign at least one approved question before publishing this test.");
            if (t.getQuestionCount() > 0 && assigned < t.getQuestionCount()) {
                throw ApiException.conflict("NOT_ENOUGH_QUESTIONS", "This test is configured for " + t.getQuestionCount() + " questions but only " + assigned + " approved questions are assigned.");
            }
            validateSectionTargets(t);
        }
    }

    @Transactional
    public TestCard createMockTest(UserPrincipal actor, MockTestRequest request) {
        Course course = courseRepository.findByIdAndDeletedAtIsNull(request.courseId()).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        MockTest t = new MockTest();
        t.setCourseId(course.getId());
        t.setTestSeriesId(request.testSeriesId());
        t.setTitle(request.title().trim());
        t.setDescription(request.description());
        t.setDurationMinutes(request.durationMinutes());
        t.setQuestionCount(request.questionCount());
        t.setMarksPerCorrect(request.marksPerCorrect());
        t.setNegativeMarks(request.negativeMarks());
        t.setRandomizeQuestions(request.randomizeQuestions());
        t.setRandomizeOptions(request.randomizeOptions());
        t.setMaxAttempts(request.maxAttempts());
        t.setAvailableFrom(request.availableFrom());
        t.setAvailableUntil(request.availableUntil());
        t.setSectionTargets(cleanSectionTargets(course, request.sectionTargets(), request.questionCount()));
        t.setPublished(false);
        t.setCreatedAt(Instant.now());
        t.setUpdatedAt(Instant.now());
        if (request.published()) throw ApiException.conflict("TEST_NEEDS_QUESTIONS", "Create the test as a draft, assign approved questions, then publish it.");
        validateMockTest(t);
        mockTestRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "MOCK_TEST", t.getId().toString(), details("title", t.getTitle(), "courseId", course.getId(), "durationMinutes", t.getDurationMinutes(), "marks", t.getMarksPerCorrect(), "negative", t.getNegativeMarks()));
        return catalogService.testCard(t, null, 0, 0, false);
    }

    @Transactional
    public TestCard updateMockTest(UserPrincipal actor, UUID id, MockTestRequest request) {
        MockTest t = mockTestRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TEST_NOT_FOUND", "Mock test not found."));
        Course course = courseRepository.findByIdAndDeletedAtIsNull(request.courseId()).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        t.setCourseId(course.getId());
        t.setTestSeriesId(request.testSeriesId());
        t.setTitle(request.title().trim());
        t.setDescription(request.description());
        t.setDurationMinutes(request.durationMinutes());
        t.setQuestionCount(request.questionCount());
        t.setMarksPerCorrect(request.marksPerCorrect());
        t.setNegativeMarks(request.negativeMarks());
        t.setRandomizeQuestions(request.randomizeQuestions());
        t.setRandomizeOptions(request.randomizeOptions());
        t.setMaxAttempts(request.maxAttempts());
        t.setAvailableFrom(request.availableFrom());
        t.setAvailableUntil(request.availableUntil());
        if (request.sectionTargets() != null) {
            t.setSectionTargets(cleanSectionTargets(course, request.sectionTargets(), request.questionCount()));
        }
        t.setPublished(request.published());
        t.setUpdatedAt(Instant.now());
        validateMockTest(t);
        mockTestRepository.save(t);
        String seriesTitle = t.getTestSeriesId() == null ? null : testSeriesRepository.findById(t.getTestSeriesId()).map(TestSeries::getTitle).orElse(null);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "MOCK_TEST", id.toString(), details("title", t.getTitle(), "published", t.isPublished(), "durationMinutes", t.getDurationMinutes(), "questionCount", t.getQuestionCount(), "marks", t.getMarksPerCorrect(), "negative", t.getNegativeMarks(), "maxAttempts", t.getMaxAttempts()));
        return catalogService.testCard(t, seriesTitle, countAssigned(id), 0, false);
    }

    @Transactional
    public void archiveMockTest(UserPrincipal actor, UUID id) {
        MockTest t = mockTestRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("TEST_NOT_FOUND", "Mock test not found."));
        t.setDeletedAt(Instant.now());
        t.setPublished(false);
        t.setUpdatedAt(Instant.now());
        mockTestRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "MOCK_TEST", id.toString(), details("title", t.getTitle()));
    }

    public List<UUID> assignedQuestions(UUID testId) {
        mockTestRepository.findByIdAndDeletedAtIsNull(testId).orElseThrow(() -> ApiException.notFound("TEST_NOT_FOUND", "Mock test not found."));
        return jdbc.queryForList("select question_id from mock_test_questions where mock_test_id = ? order by sort_order asc", UUID.class, testId);
    }

    @Transactional
    public List<UUID> assignQuestions(UserPrincipal actor, UUID testId, AssignQuestionsRequest request) {
        MockTest t = mockTestRepository.findByIdAndDeletedAtIsNull(testId).orElseThrow(() -> ApiException.notFound("TEST_NOT_FOUND", "Mock test not found."));
        List<UUID> ids = request.questionIds().stream().filter(Objects::nonNull).distinct().toList();
        if (!ids.isEmpty()) {
            List<Question> questions = questionRepository.findByIdInAndDeletedAtIsNull(ids);
            if (questions.size() != ids.size()) throw ApiException.badRequest("QUESTION_NOT_FOUND", "One or more selected questions no longer exist.");
            List<UUID> notApproved = questions.stream().filter(q -> q.getStatus() != QuestionStatus.APPROVED).map(Question::getId).toList();
            if (!notApproved.isEmpty()) throw ApiException.badRequest("QUESTION_NOT_APPROVED", "Only approved questions can be added to a mock test. Approve: " + notApproved.size() + " question(s) first.");
            Set<UUID> subjectIds = questions.stream().map(Question::getSubjectId).collect(Collectors.toSet());
            Set<UUID> courseSubjectIds = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(t.getCourseId()).stream().map(Subject::getId).collect(Collectors.toSet());
            if (!courseSubjectIds.containsAll(subjectIds)) throw ApiException.badRequest("QUESTION_COURSE_MISMATCH", "All questions in a test must belong to subjects of the test's course.");
        }
        jdbc.update("delete from mock_test_questions where mock_test_id = ?", testId);
        int order = 0;
        for (UUID qid : ids) {
            jdbc.update("insert into mock_test_questions(mock_test_id, question_id, sort_order) values (?, ?, ?)", testId, qid, order++);
        }
        if (t.isPublished()) {
            int assigned = countAssigned(testId);
            int before = ids.size();
            if (assigned == 0) throw ApiException.conflict("TEST_NEEDS_QUESTIONS", "A published test must keep at least one approved question. Add replacements before removing all questions.");
            if (t.getQuestionCount() > 0 && assigned < t.getQuestionCount()) {
                throw ApiException.conflict("NOT_ENOUGH_QUESTIONS", "This published test needs " + t.getQuestionCount() + " approved questions but only " + assigned + " would remain.");
            }
            validateSectionTargets(t);
        }
        t.setUpdatedAt(Instant.now());
        mockTestRepository.save(t);
        auditService.log(actor.getId(), actor.getEmail(), "ASSIGN_QUESTIONS", "MOCK_TEST", testId.toString(), details("title", t.getTitle(), "questionCount", ids.size()));
        return ids;
    }

    // ---------- questions ----------

    private boolean hasDuplicateHash(String hash, UUID excludeId) {
        return excludeId == null ? questionRepository.existsByContentHashAndDeletedAtIsNull(hash)
                : questionRepository.existsByContentHashAndDeletedAtIsNullAndIdNot(hash, excludeId);
    }

    private String normalizeText(String text) {
        return text == null ? "" : text.toLowerCase().trim().replaceAll("\\s+", " ");
    }

    private String contentHash(QuestionRequest req, List<OptionRequest> options) {
        StringBuilder sb = new StringBuilder(req.language().toLowerCase()).append('|').append(normalizeText(req.questionText()));
        options.stream().sorted(Comparator.comparing(OptionRequest::key)).forEach(o ->
                sb.append('|').append(o.key()).append(':').append(normalizeText(o.text())).append(':').append(o.correct() ? '1' : '0'));
        return Hashing.sha256(sb.toString());
    }

    private static void validateImageUrl(String value, String label) {
        if (value == null || value.isBlank()) return;
        String v = value.trim();
        if (v.startsWith("/api/public/questions/image/")) return;
        try {
            java.net.URI uri = java.net.URI.create(v);
            String scheme = uri.getScheme();
            if (("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) && uri.getHost() != null && !uri.getHost().isBlank()) return;
        } catch (Exception ignored) {
        }
        throw ApiException.badRequest("INVALID_IMAGE_URL", label + " is not valid. Use a full URL starting with http:// or https://, or an uploaded image URL.");
    }

    private List<OptionRequest> validateOptions(List<OptionRequest> options) {
        List<OptionRequest> normalized = options.stream().map(o -> new OptionRequest(o.key().trim().toUpperCase(), o.text().trim(), o.imageUrl(), o.correct()))
                .sorted(Comparator.comparing(OptionRequest::key)).toList();
        Set<String> keys = new HashSet<>();
        int correct = 0;
        for (OptionRequest o : normalized) {
            if (!keys.add(o.key())) throw ApiException.badRequest("DUPLICATE_OPTION_KEY", "Option keys must be unique.");
            validateImageUrl(o.imageUrl(), "Option image URL");
            if (o.correct()) correct++;
        }
        if (correct != 1) throw ApiException.badRequest("EXACTLY_ONE_CORRECT", "Mark exactly one option as the correct answer.");
        return normalized;
    }

    private void applyQuestion(Question q, QuestionRequest req) {
        q.setSubjectId(req.subjectId());
        q.setTopicId(req.topicId());
        q.setLanguage(req.language());
        q.setQuestionText(req.questionText().trim());
        q.setQuestionImageUrl(req.questionImageUrl());
        q.setDifficulty(req.difficulty());
        q.setMarks(req.marks());
        q.setNegativeMarks(req.negativeMarks());
        String sourceRef = req.sourceRef();
        q.setSourceRef(sourceRef == null || sourceRef.isBlank() ? generateQuestionId() : sourceRef.trim());
        q.setExplanation(req.explanation());
        q.setStatus(req.status());
    }

    private Map<String, Object> snapshot(Question q) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("questionGroupId", q.getQuestionGroupId().toString());
        snap.put("subjectId", q.getSubjectId().toString());
        snap.put("topicId", q.getTopicId() == null ? null : q.getTopicId().toString());
        snap.put("language", q.getLanguage());
        snap.put("questionText", q.getQuestionText());
        snap.put("questionImageUrl", q.getQuestionImageUrl());
        snap.put("difficulty", q.getDifficulty().name());
        snap.put("marks", q.getMarks());
        snap.put("negativeMarks", q.getNegativeMarks());
        snap.put("sourceRef", q.getSourceRef());
        snap.put("explanation", q.getExplanation());
        snap.put("status", q.getStatus().name());
        List<Map<String, Object>> options = q.getOptions().stream().sorted(Comparator.comparingInt(QuestionOption::getSortOrder)).map(o -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", o.getOptionKey());
            m.put("text", o.getOptionText());
            m.put("imageUrl", o.getOptionImageUrl());
            m.put("correct", o.isCorrect());
            return m;
        }).toList();
        snap.put("options", options);
        return snap;
    }

    private void saveVersion(Question q, UUID actorId) {
        QuestionVersion version = new QuestionVersion();
        version.setQuestionId(q.getId());
        version.setVersionNo(q.getCurrentVersion());
        version.setSnapshot(snapshot(q));
        version.setChangedBy(actorId);
        version.setCreatedAt(Instant.now());
        questionVersionRepository.save(version);
    }

    private void validateQuestionReferences(QuestionRequest req) {
        validateImageUrl(req.questionImageUrl(), "Question image URL");
        subjectRepository.findByIdAndDeletedAtIsNull(req.subjectId()).orElseThrow(() -> ApiException.badRequest("SUBJECT_NOT_FOUND", "Selected subject was not found."));
        if (req.topicId() != null) {
            Topic topic = topicRepository.findByIdAndDeletedAtIsNull(req.topicId()).orElseThrow(() -> ApiException.badRequest("TOPIC_NOT_FOUND", "Selected topic was not found."));
            if (!topic.getSubjectId().equals(req.subjectId())) throw ApiException.badRequest("TOPIC_MISMATCH", "The selected topic does not belong to the selected subject.");
        }
        if (req.status() == QuestionStatus.ARCHIVED) throw ApiException.badRequest("INVALID_STATUS", "Use the archive action to archive a question.");
    }

    private void addOptions(Question q, List<OptionRequest> options) {
        int i = 0;
        for (OptionRequest o : options) {
            QuestionOption option = new QuestionOption();
            option.setQuestion(q);
            option.setOptionKey(o.key());
            option.setOptionText(o.text());
            option.setOptionImageUrl(o.imageUrl());
            option.setCorrect(o.correct());
            option.setSortOrder(i++);
            q.getOptions().add(option);
        }
    }

    @Transactional
    public QuestionAdminView createQuestion(UserPrincipal actor, QuestionRequest request) {
        validateQuestionReferences(request);
        List<OptionRequest> options = validateOptions(request.options());
        String hash = contentHash(request, options);
        if (hasDuplicateHash(hash, null) && !Boolean.TRUE.equals(request.allowDuplicate())) {
            throw ApiException.conflict("DUPLICATE_QUESTION", "An identical question already exists in the bank for this language. Review it first, or set allowDuplicate to add it anyway.");
        }
        if (request.questionGroupId() != null && questionRepository.findByQuestionGroupIdAndDeletedAtIsNull(request.questionGroupId()).isEmpty()) {
            throw ApiException.badRequest("QUESTION_GROUP_NOT_FOUND", "The translation group was not found.");
        }
        Instant now = Instant.now();
        Question q = new Question();
        q.setQuestionGroupId(request.questionGroupId() != null ? request.questionGroupId() : UUID.randomUUID());
        applyQuestion(q, request);
        q.setContentHash(hash);
        q.setCurrentVersion(1);
        q.setCreatedBy(actor.getId());
        q.setUpdatedBy(actor.getId());
        if (q.getStatus() == QuestionStatus.APPROVED) {
            q.setReviewedBy(actor.getId());
            q.setReviewedAt(now);
        }
        q.setCreatedAt(now);
        q.setUpdatedAt(now);
        addOptions(q, options);
        questionRepository.saveAndFlush(q);
        questionImageService.linkRegisteredImages(q);
        saveVersion(q, actor.getId());
        return questionView(q);
    }

    @Transactional
    public QuestionAdminView updateQuestion(UserPrincipal actor, UUID id, QuestionRequest request) {
        Question q = questionRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        validateQuestionReferences(request);
        List<OptionRequest> options = validateOptions(request.options());
        String hash = contentHash(request, options);
        if (hasDuplicateHash(hash, id) && !Boolean.TRUE.equals(request.allowDuplicate())) {
            throw ApiException.conflict("DUPLICATE_QUESTION", "Another question with identical content already exists. Set allowDuplicate to save this change anyway.");
        }
        Instant now = Instant.now();
        applyQuestion(q, request);
        q.setContentHash(hash);
        q.setUpdatedBy(actor.getId());
        q.setUpdatedAt(now);
        if (q.getStatus() == QuestionStatus.APPROVED) {
            q.setReviewedBy(actor.getId());
            q.setReviewedAt(now);
        }
        // Flush the orphan removal first, then add the new options to avoid unique key conflicts.
        q.getOptions().clear();
        questionRepository.saveAndFlush(q);
        addOptions(q, options);
        q.setCurrentVersion(q.getCurrentVersion() + 1);
        questionRepository.saveAndFlush(q);
        questionImageService.linkRegisteredImages(q);
        saveVersion(q, actor.getId());
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "QUESTION", id.toString(), details("version", q.getCurrentVersion(), "status", q.getStatus().name()));
        return questionView(q);
    }

    @Transactional
    public void archiveQuestion(UserPrincipal actor, UUID id) {
        Question q = questionRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        List<UUID> testIds = jdbc.queryForList("select mock_test_id from mock_test_questions where question_id = ?", UUID.class, id);
        List<String> broken = new ArrayList<>();
        if (!testIds.isEmpty()) {
            jdbc.update("delete from mock_test_questions where question_id = ?", id);
            for (UUID testId : testIds) {
                MockTest t = mockTestRepository.findByIdAndDeletedAtIsNull(testId).orElse(null);
                if (t == null || !t.isPublished()) continue;
                int assigned = countAssigned(testId);
                if (assigned == 0 || (t.getQuestionCount() > 0 && assigned < t.getQuestionCount())) broken.add(t.getTitle());
            }
        }
        if (!broken.isEmpty()) {
            throw ApiException.conflict("QUESTION_IN_USE_BY_PUBLISHED_TEST", "Add replacement questions before archiving this question. These published tests would no longer have enough questions: " + String.join(", ", broken));
        }
        q.setStatus(QuestionStatus.ARCHIVED);
        q.setDeletedAt(Instant.now());
        q.setUpdatedBy(actor.getId());
        q.setUpdatedAt(Instant.now());
        questionRepository.save(q);
        questionImageService.markPendingForDeletedQuestion(q.getSourceRef());
        auditService.log(actor.getId(), actor.getEmail(), "ARCHIVE", "QUESTION", id.toString(), details("version", q.getCurrentVersion()));
    }

    public List<QuestionAdminView> listQuestions(UUID subjectId, UUID courseId, UUID topicId, QuestionStatus status, String language, String q, String difficulty) {
        return listQuestions(subjectId, courseId, topicId, status, language, q, difficulty, null, null);
    }

    public List<QuestionAdminView> listQuestions(UUID subjectId, UUID courseId, UUID topicId, QuestionStatus status, String language, String q, String difficulty,
                                                 UUID examinationId, UUID mockTestId) {
        List<UUID> courseSubjectIds = null;
        if (courseId != null) {
            courseSubjectIds = subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(courseId).stream().map(Subject::getId).toList();
            if (courseSubjectIds.isEmpty()) return List.of();
        } else if (examinationId != null) {
            List<UUID> examCourseIds = courseRepository.findForAdmin(examinationId).stream().map(Course::getId).toList();
            if (examCourseIds.isEmpty()) return List.of();
            courseSubjectIds = examCourseIds.stream()
                    .flatMap(cid -> subjectRepository.findByCourseIdAndDeletedAtIsNullOrderBySortOrderAscNameAsc(cid).stream())
                    .map(Subject::getId).toList();
            if (courseSubjectIds.isEmpty()) return List.of();
        }
        List<UUID> mockQuestionIds = null;
        if (mockTestId != null) {
            mockQuestionIds = jdbc.queryForList("select question_id from mock_test_questions where mock_test_id = ?", UUID.class, mockTestId);
            if (mockQuestionIds.isEmpty()) return List.of();
        }
        final List<UUID> subjectFilter = courseSubjectIds;
        final List<UUID> mockFilter = mockQuestionIds;
        final UUID idSearch;
        if (q != null && !q.isBlank()) {
            UUID parsed = null;
            try { parsed = UUID.fromString(q.trim()); } catch (IllegalArgumentException ignored) { }
            idSearch = parsed;
        } else {
            idSearch = null;
        }
        Specification<Question> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (subjectId != null) predicates.add(cb.equal(root.get("subjectId"), subjectId));
            if (subjectFilter != null) predicates.add(root.get("subjectId").in(subjectFilter));
            if (topicId != null) predicates.add(cb.equal(root.get("topicId"), topicId));
            if (mockFilter != null) predicates.add(root.get("id").in(mockFilter));
            if (status != null) predicates.add(cb.equal(root.get("status"), status));
            if (language != null && !language.isBlank()) predicates.add(cb.equal(root.get("language"), language.trim()));
            if (difficulty != null && !difficulty.isBlank()) predicates.add(cb.equal(root.get("difficulty"), in.group2.exam.common.Enums.Difficulty.valueOf(difficulty.trim().toUpperCase())));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase() + "%";
                Predicate textMatch = cb.or(cb.like(cb.lower(root.get("questionText")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("sourceRef"), "")), like));
                if (idSearch != null) textMatch = cb.or(textMatch, cb.equal(root.get("id"), idSearch));
                predicates.add(textMatch);
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        List<Question> questions = questionRepository.findAll(spec, PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "createdAt"))).getContent();
        return questions.stream().map(this::questionView).toList();
    }

    public List<QuestionVersionView> questionHistory(UUID id) {
        questionRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        Map<UUID, String> users = new HashMap<>();
        return questionVersionRepository.findByQuestionIdOrderByVersionNoDesc(id).stream().map(v -> {
            String name = null;
            if (v.getChangedBy() != null) {
                name = users.computeIfAbsent(v.getChangedBy(), uid -> userRepository.findById(uid)
                        .map(u -> u.getFullName() == null || u.getFullName().isBlank() ? u.getEmail() : u.getFullName() + " (" + u.getEmail() + ")")
                        .orElse(uid.toString()));
            }
            return new QuestionVersionView(v.getId(), v.getVersionNo(), v.getChangedBy(), name, v.getCreatedAt(), v.getSnapshot());
        }).toList();
    }

    public QuestionAdminView getQuestion(UUID id) {
        return questionView(questionRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found.")));
    }

    private QuestionAdminView questionView(Question q) {
        Subject subject = subjectRepository.findById(q.getSubjectId()).orElse(null);
        Course course = subject == null ? null : courseRepository.findById(subject.getCourseId()).orElse(null);
        Examination exam = course == null ? null : examinationRepository.findById(course.getExaminationId()).orElse(null);
        String topicName = q.getTopicId() == null ? null : topicRepository.findById(q.getTopicId()).map(Topic::getName).orElse(null);
        List<OptionRequest> options = q.getOptions().stream().sorted(Comparator.comparingInt(QuestionOption::getSortOrder))
                .map(o -> new OptionRequest(o.getOptionKey(), o.getOptionText(), o.getOptionImageUrl(), o.isCorrect())).toList();
        boolean duplicates = q.getContentHash() != null && questionRepository.countByContentHashAndDeletedAtIsNull(q.getContentHash()) > 1;
        return new QuestionAdminView(q.getId(), q.getQuestionGroupId(), q.getSubjectId(), subject == null ? "" : subject.getName(),
                course == null ? null : course.getId(), course == null ? "" : course.getName(),
                exam == null ? null : exam.getId(), exam == null ? "" : exam.getName(),
                q.getTopicId(), topicName, q.getLanguage(),
                q.getQuestionText(), q.getQuestionImageUrl(), q.getDifficulty(), q.getMarks(), q.getNegativeMarks(), q.getSourceRef(),
                q.getExplanation(), q.getStatus(), q.getCurrentVersion(), q.getContentHash(), options, q.getCreatedAt(), q.getUpdatedAt(), duplicates);
    }
}
