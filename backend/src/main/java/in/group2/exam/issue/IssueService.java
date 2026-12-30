package in.group2.exam.issue;

import in.group2.exam.admin.AuditService;
import in.group2.exam.auth.User;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.auth.UserRepository;
import in.group2.exam.catalog.Course;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.catalog.MockTest;
import in.group2.exam.catalog.MockTestRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.IssueCategory;
import in.group2.exam.common.Enums.IssueStatus;
import in.group2.exam.exam.AttemptQuestion;
import in.group2.exam.exam.AttemptQuestionRepository;
import in.group2.exam.exam.TestAttempt;
import in.group2.exam.exam.TestAttemptRepository;
import in.group2.exam.issue.IssueDtos.*;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class IssueService {
    private static final String REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final List<IssueStatus> ACTIVE_STATUSES = List.of(IssueStatus.OPEN, IssueStatus.UNDER_REVIEW);

    private final QuestionIssueRepository issueRepository;
    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final MockTestRepository mockTestRepository;
    private final TestAttemptRepository attemptRepository;
    private final AttemptQuestionRepository attemptQuestionRepository;
    private final AuditService auditService;

    private IssueCategory parseCategory(String value) {
        try {
            return IssueCategory.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            throw ApiException.badRequest("INVALID_ISSUE_CATEGORY", "Choose a valid issue category.");
        }
    }

    private IssueStatus parseStatus(String value) {
        try {
            return IssueStatus.valueOf(value.trim().toUpperCase(Locale.ROOT).replace(' ', '_'));
        } catch (Exception ex) {
            throw ApiException.badRequest("INVALID_ISSUE_STATUS", "Status must be OPEN, UNDER_REVIEW, RESOLVED or REJECTED.");
        }
    }

    private String mockTestNumber(String testTitle, String supplied) {
        if (supplied != null && !supplied.isBlank()) return supplied.trim();
        if (testTitle != null) {
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("(?i)mock\\s*(?:test)?\\s*[-–]?\\s*(\\d{1,3})").matcher(testTitle);
            if (matcher.find()) return matcher.group(1);
            return testTitle;
        }
        return "N/A";
    }

    private String newReferenceId() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder("G2Q-");
            for (int i = 0; i < 8; i++) sb.append(REF_ALPHABET.charAt(RANDOM.nextInt(REF_ALPHABET.length())));
            String ref = sb.toString();
            if (!issueRepository.existsByReferenceId(ref)) return ref;
        }
        return "G2Q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase(Locale.ROOT);
    }

    private IssueView view(QuestionIssue issue) {
        User student = userRepository.findById(issue.getUserId()).orElse(null);
        Course course = issue.getCourseId() == null ? null : courseRepository.findById(issue.getCourseId()).orElse(null);
        MockTest test = issue.getMockTestId() == null ? null : mockTestRepository.findById(issue.getMockTestId()).orElse(null);
        String questionText = null;
        if (issue.getQuestionId() != null) {
            questionText = attemptQuestionRepository.findByAttemptIdOrderByDisplayOrderAsc(issue.getAttemptId() == null ? new UUID(0, 0) : issue.getAttemptId()).stream()
                    .filter(q -> q.getQuestionId().equals(issue.getQuestionId()))
                    .map(q -> String.valueOf(q.getSnapshot().getOrDefault("questionText", "")))
                    .findFirst().orElse(null);
        }
        String resolvedByName = issue.getResolvedBy() == null ? null : userRepository.findById(issue.getResolvedBy())
                .map(u -> u.getFullName() == null || u.getFullName().isBlank() ? u.getEmail() : u.getFullName()).orElse(null);
        return new IssueView(issue.getId(), issue.getReferenceId(), issue.getUserId(),
                student == null ? "" : student.getFullName(), student == null ? "" : student.getEmail(),
                issue.getCourseId(), course == null ? "" : course.getName(), issue.getAttemptId(), issue.getMockTestId(),
                test == null ? "" : test.getTitle(), issue.getMockTestNumber(), issue.getQuestionId(), issue.getQuestionRef(),
                questionText, issue.getIssueCategory().name(), issue.getDescription(), issue.getStatus().name(),
                issue.getResolutionNote(), issue.getResolvedAt(), resolvedByName, issue.getCreatedAt(), issue.getUpdatedAt());
    }

    @Transactional
    public IssueView report(UUID userId, ReportIssueRequest request) {
        if (request.attemptId() == null) {
            throw ApiException.badRequest("ATTEMPT_REQUIRED", "Open the mock test or its result to report a question.");
        }
        TestAttempt attempt = attemptRepository.findById(request.attemptId())
                .filter(a -> a.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found."));
        AttemptQuestion aq = attemptQuestionRepository.findByAttemptIdAndQuestionId(attempt.getId(), request.questionId())
                .orElseThrow(() -> ApiException.badRequest("QUESTION_NOT_IN_ATTEMPT", "That question does not belong to this attempt."));
        if (request.mockTestNumber() == null || request.mockTestNumber().isBlank()) {
            throw ApiException.badRequest("MOCK_TEST_NUMBER_REQUIRED", "Mock Test Number is required.");
        }
        IssueCategory category = parseCategory(request.issueCategory());
        if (request.description() == null || request.description().trim().length() < 5) {
            throw ApiException.badRequest("DESCRIPTION_REQUIRED", "Describe the problem in at least 5 characters.");
        }
        Optional<QuestionIssue> duplicate = issueRepository.findFirstByUserIdAndQuestionIdAndIssueCategoryAndStatusInOrderByCreatedAtDesc(
                userId, request.questionId(), category, ACTIVE_STATUSES);
        if (duplicate.isPresent()) {
            throw ApiException.conflict("DUPLICATE_ISSUE", "You already have an open report for this question (" + duplicate.get().getReferenceId() + "). We will review it soon.");
        }
        Map<String, Object> snap = aq.getSnapshot();
        String sourceRef = snap.get("sourceRef") == null ? null : String.valueOf(snap.get("sourceRef"));
        if (sourceRef == null || sourceRef.isBlank() || "null".equals(sourceRef)) sourceRef = request.questionId().toString();
        Instant now = Instant.now();
        QuestionIssue issue = new QuestionIssue();
        issue.setReferenceId(newReferenceId());
        issue.setUserId(userId);
        issue.setAttemptId(attempt.getId());
        issue.setMockTestId(attempt.getMockTestId());
        issue.setCourseId(attempt.getCourseId());
        issue.setQuestionId(request.questionId());
        issue.setMockTestNumber(request.mockTestNumber().trim());
        issue.setQuestionRef(sourceRef.length() > 300 ? sourceRef.substring(0, 300) : sourceRef);
        issue.setIssueCategory(category);
        issue.setDescription(request.description().trim());
        issue.setStatus(IssueStatus.OPEN);
        issue.setCreatedAt(now);
        issue.setUpdatedAt(now);
        issueRepository.save(issue);
        auditService.log(userId, "student", "CREATE", "QUESTION_ISSUE", issue.getId().toString(),
                Map.of("referenceId", issue.getReferenceId(), "questionId", issue.getQuestionId().toString(), "category", category.name()));
        return view(issue);
    }

    @Transactional(readOnly = true)
    public List<IssueView> listMine(UUID userId) {
        return issueRepository.findByUserIdOrderByCreatedAtDesc(userId).stream().map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public IssueView getMine(UUID userId, UUID id) {
        QuestionIssue issue = issueRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> ApiException.notFound("ISSUE_NOT_FOUND", "Issue report not found."));
        return view(issue);
    }

    @Transactional(readOnly = true)
    public List<IssueView> adminList(UUID courseId, UUID mockTestId, String mockTestNumber, String questionRef, String status) {
        IssueStatus statusFilter = status == null || status.isBlank() || "ALL".equalsIgnoreCase(status) ? null : parseStatus(status);
        Specification<QuestionIssue> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (courseId != null) predicates.add(cb.equal(root.get("courseId"), courseId));
            if (mockTestId != null) predicates.add(cb.equal(root.get("mockTestId"), mockTestId));
            if (statusFilter != null) predicates.add(cb.equal(root.get("status"), statusFilter));
            if (mockTestNumber != null && !mockTestNumber.isBlank()) {
                String like = "%" + mockTestNumber.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.like(cb.lower(root.get("mockTestNumber")), like));
            }
            if (questionRef != null && !questionRef.isBlank()) {
                String like = "%" + questionRef.trim().toLowerCase(Locale.ROOT) + "%";
                Predicate byRef = cb.like(cb.lower(root.get("questionRef")), like);
                UUID parsed = null;
                try { parsed = UUID.fromString(questionRef.trim()); } catch (IllegalArgumentException ignored) { }
                predicates.add(parsed == null ? byRef : cb.or(byRef, cb.equal(root.get("questionId"), parsed)));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return issueRepository.findAll(spec, PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "createdAt"))).getContent()
                .stream().map(this::view).toList();
    }

    @Transactional
    public IssueView adminUpdate(UserPrincipal actor, UUID id, UpdateIssueRequest request) {
        QuestionIssue issue = issueRepository.findById(id).orElseThrow(() -> ApiException.notFound("ISSUE_NOT_FOUND", "Issue report not found."));
        IssueStatus next = parseStatus(request.status());
        issue.setStatus(next);
        if (request.resolutionNote() != null) issue.setResolutionNote(request.resolutionNote().trim());
        if (next == IssueStatus.RESOLVED || next == IssueStatus.REJECTED) {
            issue.setResolvedBy(actor.getId());
            issue.setResolvedAt(Instant.now());
        } else {
            issue.setResolvedBy(null);
            issue.setResolvedAt(null);
        }
        issue.setUpdatedAt(Instant.now());
        issueRepository.save(issue);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "QUESTION_ISSUE", id.toString(),
                Map.of("referenceId", issue.getReferenceId(), "status", next.name()));
        return view(issue);
    }

    @Transactional
    public IssueView adminGet(UUID id) {
        QuestionIssue issue = issueRepository.findById(id).orElseThrow(() -> ApiException.notFound("ISSUE_NOT_FOUND", "Issue report not found."));
        return view(issue);
    }
}
