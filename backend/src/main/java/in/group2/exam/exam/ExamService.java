package in.group2.exam.exam;

import in.group2.exam.access.AccessService;
import in.group2.exam.catalog.Course;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.catalog.MockTest;
import in.group2.exam.catalog.MockTestRepository;
import in.group2.exam.catalog.Subject;
import in.group2.exam.catalog.SubjectRepository;
import in.group2.exam.catalog.Topic;
import in.group2.exam.catalog.TopicRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.AnswerStatus;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.common.Enums.TimeEvent;
import in.group2.exam.exam.ExamDtos.*;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionOption;
import in.group2.exam.question.QuestionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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

@Slf4j
@Service
@RequiredArgsConstructor
public class ExamService {
    private final MockTestRepository mockTestRepository;
    private final CourseRepository courseRepository;
    private final QuestionRepository questionRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final TestAttemptRepository attemptRepository;
    private final AttemptQuestionRepository attemptQuestionRepository;
    private final AttemptAnswerRepository attemptAnswerRepository;
    private final QuestionTimeLogRepository timeLogRepository;
    private final TestResultRepository resultRepository;
    private final AccessService accessService;
    private final NotificationService notificationService;
    private final JdbcTemplate jdbc;

    private static final long MAX_SAVE_DELTA_MS = 30_000L;
    private static final long MAX_HEARTBEAT_DELTA_MS = 15_000L;
    private static final long MAX_PAUSE_MS = 12 * 60 * 60 * 1000L;

    // ---------- snapshot helpers ----------

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> list(Object value) {
        return value instanceof List<?> l ? (List<Map<String, Object>>) l : List.of();
    }

    private static String str(Map<String, Object> snapshot, String key) {
        Object v = snapshot.get(key);
        return v == null ? null : String.valueOf(v);
    }

    private static List<String> correctKeys(Map<String, Object> snapshot) {
        Object value = snapshot.get("correctKeys");
        if (value instanceof Collection<?> c) return c.stream().map(String::valueOf).toList();
        return List.of();
    }

    private static List<OptionView> optionViews(Map<String, Object> snapshot) {
        return optionViews(snapshot, "options");
    }

    private static List<OptionView> optionViews(Map<String, Object> snapshot, String key) {
        List<OptionView> options = new ArrayList<>();
        for (Map<String, Object> o : list(snapshot.get(key))) {
            options.add(new OptionView(str(o, "key"), str(o, "text"), str(o, "imageUrl")));
        }
        return options;
    }

    private Map<String, Object> buildSnapshot(Question q, Question translation, MockTest test, Map<UUID, String> subjectNames, Map<UUID, String> topicNames) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("questionId", q.getId().toString());
        snap.put("questionGroupId", q.getQuestionGroupId().toString());
        snap.put("language", q.getLanguage());
        snap.put("questionText", q.getQuestionText());
        snap.put("translatedQuestionText", translation == null ? null : translation.getQuestionText());
        snap.put("questionImageUrl", q.getQuestionImageUrl());
        snap.put("difficulty", q.getDifficulty().name());
        snap.put("sourceRef", q.getSourceRef());
        snap.put("subjectId", q.getSubjectId().toString());
        snap.put("subjectName", subjectNames.getOrDefault(q.getSubjectId(), "General Studies"));
        snap.put("topicId", q.getTopicId() == null ? null : q.getTopicId().toString());
        snap.put("topicName", q.getTopicId() == null ? "General" : topicNames.getOrDefault(q.getTopicId(), "General"));
        snap.put("marks", test.getMarksPerCorrect());
        snap.put("negativeMarks", test.getNegativeMarks());
        snap.put("explanation", q.getExplanation());
        List<Map<String, Object>> options = new ArrayList<>();
        List<String> correct = new ArrayList<>();
        for (QuestionOption o : q.getOptions()) {
            Map<String, Object> opt = new LinkedHashMap<>();
            opt.put("key", o.getOptionKey());
            opt.put("text", o.getOptionText());
            opt.put("imageUrl", o.getOptionImageUrl());
            options.add(opt);
            if (o.isCorrect()) correct.add(o.getOptionKey());
        }
        if (test.isRandomizeOptions()) Collections.shuffle(options);
        snap.put("options", options);
        if (translation != null) {
            List<Map<String, Object>> translatedOptions = new ArrayList<>();
            for (QuestionOption option : translation.getOptions()) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("key", option.getOptionKey());
                item.put("text", option.getOptionText());
                item.put("imageUrl", option.getOptionImageUrl());
                translatedOptions.add(item);
            }
            snap.put("translatedOptions", translatedOptions);
        }
        snap.put("correctKeys", correct);
        return snap;
    }

    // ---------- start / state ----------

    @Transactional
    public AttemptState startAttempt(UUID userId, UUID mockTestId) {
        MockTest test = mockTestRepository.findByIdAndDeletedAtIsNull(mockTestId)
                .filter(MockTest::isPublished)
                .orElseThrow(() -> ApiException.notFound("TEST_NOT_FOUND", "That mock test was not found or is not published."));
        Instant now = Instant.now();
        if (test.getAvailableFrom() != null && now.isBefore(test.getAvailableFrom())) {
            throw ApiException.badRequest("TEST_NOT_STARTED", "This test is not available yet.");
        }
        if (test.getAvailableUntil() != null && now.isAfter(test.getAvailableUntil())) {
            throw ApiException.badRequest("TEST_CLOSED", "This test is closed.");
        }
        accessService.requireAccess(userId, test.getCourseId());

        Optional<TestAttempt> inProgress = attemptRepository.findByUserIdAndMockTestIdAndStatus(userId, mockTestId, AttemptStatus.IN_PROGRESS);
        if (inProgress.isPresent()) {
            TestAttempt attempt = inProgress.get();
            if (!now.isBefore(attempt.getDeadlineAt())) {
                attempt = finalizeAttempt(attempt.getId(), AttemptStatus.AUTO_SUBMITTED);
            }
            return buildState(attempt);
        }
        if (test.getMaxAttempts() > 0) {
            long used = attemptRepository.countByUserIdAndMockTestIdAndStatusIn(userId, mockTestId, List.of(AttemptStatus.SUBMITTED, AttemptStatus.AUTO_SUBMITTED));
            if (used >= test.getMaxAttempts()) {
                throw ApiException.forbidden("MAX_ATTEMPTS_REACHED", "You have used all " + test.getMaxAttempts() + " attempts for this test.");
            }
        }

        List<UUID> linkedIds = jdbc.queryForList("""
                select mtq.question_id from mock_test_questions mtq
                join questions q on q.id = mtq.question_id
                where mtq.mock_test_id = ? and q.status = 'APPROVED' and q.deleted_at is null
                order by mtq.sort_order asc, q.created_at asc
                """, UUID.class, mockTestId);
        if (linkedIds.isEmpty()) throw ApiException.badRequest("TEST_HAS_NO_QUESTIONS", "This test has no approved questions yet.");

        Map<UUID, Question> questionMap = questionRepository.findByIdInAndDeletedAtIsNull(linkedIds).stream()
                .collect(Collectors.toMap(Question::getId, Function.identity()));
        List<Question> questions = linkedIds.stream().map(questionMap::get).filter(Objects::nonNull).collect(Collectors.toCollection(ArrayList::new));
        if (test.isRandomizeQuestions()) Collections.shuffle(questions);
        if (test.getQuestionCount() > 0 && questions.size() > test.getQuestionCount()) {
            questions = new ArrayList<>(questions.subList(0, test.getQuestionCount()));
        }
        if (questions.isEmpty()) throw ApiException.badRequest("TEST_HAS_NO_QUESTIONS", "This test has no approved questions yet.");

        Course course = courseRepository.findById(test.getCourseId()).orElseThrow(() -> new IllegalStateException("Course for test is missing"));
        Set<UUID> subjectIds = questions.stream().map(Question::getSubjectId).collect(Collectors.toSet());
        Set<UUID> topicIds = questions.stream().map(Question::getTopicId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<UUID, String> subjectNames = subjectRepository.findAllById(subjectIds).stream().collect(Collectors.toMap(Subject::getId, Subject::getName));
        Map<UUID, String> topicNames = topicRepository.findAllById(topicIds).stream().collect(Collectors.toMap(Topic::getId, Topic::getName));
        Set<UUID> questionGroupIds = questions.stream().map(Question::getQuestionGroupId).collect(Collectors.toSet());
        Map<UUID, Question> translations = questionRepository.findByQuestionGroupIdInAndDeletedAtIsNull(questionGroupIds).stream()
                .filter(q -> "te".equals(q.getLanguage()))
                .collect(Collectors.toMap(Question::getQuestionGroupId, Function.identity(), (first, ignored) -> first));

        TestAttempt attempt = new TestAttempt();
        attempt.setUserId(userId);
        attempt.setMockTestId(test.getId());
        attempt.setCourseId(test.getCourseId());
        attempt.setStatus(AttemptStatus.IN_PROGRESS);
        attempt.setStartedAt(now);
        attempt.setDeadlineAt(now.plus(Duration.ofMinutes(test.getDurationMinutes())));
        attempt.setLastActivityAt(now);
        attempt.setTotalQuestions(questions.size());
        attempt.setMaxMarks(test.getMarksPerCorrect().multiply(BigDecimal.valueOf(questions.size())).setScale(2, RoundingMode.HALF_UP));
        Map<String, Object> testSnap = new LinkedHashMap<>();
        testSnap.put("testTitle", test.getTitle());
        testSnap.put("courseName", course.getName());
        testSnap.put("durationMinutes", test.getDurationMinutes());
        testSnap.put("marksPerCorrect", test.getMarksPerCorrect());
        testSnap.put("negativeMarks", test.getNegativeMarks());
        testSnap.put("randomizeQuestions", test.isRandomizeQuestions());
        testSnap.put("randomizeOptions", test.isRandomizeOptions());
        attempt.setTestSnapshot(testSnap);
        attemptRepository.save(attempt);

        List<AttemptQuestion> attemptQuestions = new ArrayList<>();
        List<AttemptAnswer> answers = new ArrayList<>();
        int order = 1;
        for (Question q : questions) {
            AttemptQuestion aq = new AttemptQuestion();
            aq.setAttemptId(attempt.getId());
            aq.setQuestionId(q.getId());
            aq.setDisplayOrder(order++);
            aq.setMarks(test.getMarksPerCorrect());
            aq.setNegativeMarks(test.getNegativeMarks());
            aq.setSnapshot(buildSnapshot(q, translations.get(q.getQuestionGroupId()), test, subjectNames, topicNames));
            attemptQuestions.add(aq);
            AttemptAnswer answer = new AttemptAnswer();
            answer.setAttemptId(attempt.getId());
            answer.setQuestionId(q.getId());
            answer.setStatus(AnswerStatus.NOT_VISITED);
            answer.setUpdatedAt(now);
            answers.add(answer);
        }
        attemptQuestionRepository.saveAll(attemptQuestions);
        attemptAnswerRepository.saveAll(answers);
        return buildState(attempt);
    }

    @Transactional
    public AttemptState restartAttempt(UUID userId, UUID mockTestId) {
        attemptRepository.findByUserIdAndMockTestIdAndStatus(userId, mockTestId, AttemptStatus.IN_PROGRESS)
                .ifPresent(attempt -> {
                    attemptRepository.delete(attempt);
                    attemptRepository.flush();
                });
        return startAttempt(userId, mockTestId);
    }

    @Transactional
    public AttemptState getAttempt(UUID userId, UUID attemptId) {
        TestAttempt attempt = ownedAttempt(attemptId, userId);
        if (attempt.getStatus() == AttemptStatus.IN_PROGRESS && !Instant.now().isBefore(attempt.getDeadlineAt())) {
            attempt = finalizeAttempt(attemptId, AttemptStatus.AUTO_SUBMITTED);
        }
        return buildState(attempt);
    }

    private TestAttempt ownedAttempt(UUID attemptId, UUID userId) {
        TestAttempt attempt = attemptRepository.findById(attemptId).orElseThrow(() -> ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found."));
        if (!attempt.getUserId().equals(userId)) throw ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found.");
        return attempt;
    }

    private AttemptState buildState(TestAttempt attempt) {
        List<AttemptQuestion> questions = attemptQuestionRepository.findByAttemptIdOrderByDisplayOrderAsc(attempt.getId());
        Map<UUID, AttemptAnswer> answers = attemptAnswerRepository.findByAttemptId(attempt.getId()).stream()
                .collect(Collectors.toMap(AttemptAnswer::getQuestionId, Function.identity()));
        boolean submitted = attempt.getStatus() != AttemptStatus.IN_PROGRESS;
        List<AttemptQuestionView> views = new ArrayList<>();
        int notVisited = 0, notAnswered = 0, answered = 0, marked = 0, answeredMarked = 0;
        for (AttemptQuestion aq : questions) {
            AttemptAnswer a = answers.get(aq.getQuestionId());
            Map<String, Object> snap = aq.getSnapshot();
            AnswerStatus status = a == null ? AnswerStatus.NOT_VISITED : a.getStatus();
            switch (status) {
                case NOT_VISITED -> notVisited++;
                case NOT_ANSWERED -> notAnswered++;
                case ANSWERED -> answered++;
                case MARKED -> marked++;
                case ANSWERED_MARKED -> answeredMarked++;
            }
            boolean isMarked = status == AnswerStatus.MARKED || status == AnswerStatus.ANSWERED_MARKED;
            views.add(new AttemptQuestionView(aq.getQuestionId(), aq.getDisplayOrder(), str(snap, "questionText"), str(snap, "questionImageUrl"),
                    optionViews(snap), aq.getMarks(), aq.getNegativeMarks(), str(snap, "subjectName"), str(snap, "topicName"),
                    str(snap, "difficulty"), str(snap, "language"), str(snap, "sourceRef"),
                    a == null ? null : a.getSelectedOptionKey(), status, isMarked, a == null ? 0 : a.getTimeSpentMs(),
                    a == null ? 0 : a.getVisitCount(), null, null, str(snap, "translatedQuestionText"), optionViews(snap, "translatedOptions")));
        }
        Map<String, Object> testSnap = attempt.getTestSnapshot();
        Instant now = Instant.now();
        long remaining = submitted ? 0 : Math.max(0, Duration.between(now, attempt.getDeadlineAt()).getSeconds());
        int durationMinutes = testSnap.get("durationMinutes") instanceof Number n ? n.intValue() : 0;
        return new AttemptState(attempt.getId(), attempt.getMockTestId(), attempt.getCourseId(), String.valueOf(testSnap.get("testTitle")),
                String.valueOf(testSnap.get("courseName")), attempt.getStatus().name(), attempt.getStartedAt(), attempt.getDeadlineAt(),
                attempt.getSubmittedAt(), now, remaining, durationMinutes, attempt.getTotalQuestions(), attempt.getMaxMarks(),
                new Counts(notVisited, notAnswered, answered, marked, answeredMarked, attempt.getTotalQuestions()), submitted, views);
    }

    // ---------- answer saving / time tracking ----------

    @Transactional
    public AnswerSaveResponse saveAnswer(UUID userId, UUID attemptId, UUID questionId, AnswerSaveRequest request) {
        TestAttempt attempt = lockOwnedAttempt(attemptId, userId);
        Instant now = Instant.now();
        if (attempt.getStatus() != AttemptStatus.IN_PROGRESS) {
            throw ApiException.conflict("ATTEMPT_SUBMITTED", "This test has already been submitted.");
        }
        AttemptAnswer answer = attemptAnswerRepository.findByAttemptIdAndQuestionId(attemptId, questionId)
                .orElseThrow(() -> ApiException.badRequest("QUESTION_NOT_IN_ATTEMPT", "That question is not part of this attempt."));
        AttemptQuestion aq = attemptQuestionRepository.findByAttemptIdAndQuestionId(attemptId, questionId)
                .orElseThrow(() -> ApiException.badRequest("QUESTION_NOT_IN_ATTEMPT", "That question is not part of this attempt."));
        if (!now.isBefore(attempt.getDeadlineAt())) {
            attempt = finalizeAttempt(attemptId, AttemptStatus.AUTO_SUBMITTED);
            return response(attempt, answer, true);
        }

        long delta = clamp(request.timeDeltaMs(), MAX_SAVE_DELTA_MS);
        if (delta > 0) answer.setTimeSpentMs(answer.getTimeSpentMs() + delta);

        boolean marked = request.markedForReview() != null ? request.markedForReview() : isMarked(answer.getStatus());
        if (request.visit()) {
            if (answer.getFirstViewedAt() == null) answer.setFirstViewedAt(now);
            answer.setVisitCount(answer.getVisitCount() + 1);
            answer.setLastViewedAt(now);
            logTime(attempt, questionId, TimeEvent.VIEW, 0, now);
        }
        if (delta > 0) logTime(attempt, questionId, TimeEvent.HEARTBEAT, delta, now);

        if (request.clearResponse()) {
            answer.setSelectedOptionKey(null);
            answer.setAnsweredAt(null);
            logTime(attempt, questionId, TimeEvent.CLEAR, 0, now);
        } else if (request.selectedOptionKey() != null) {
            String key = request.selectedOptionKey().trim().toUpperCase();
            boolean valid = list(aq.getSnapshot().get("options")).stream().anyMatch(o -> key.equals(String.valueOf(o.get("key"))));
            if (!valid) throw ApiException.badRequest("INVALID_OPTION", "That answer option does not exist for this question.");
            answer.setSelectedOptionKey(key);
            if (answer.getAnsweredAt() == null) answer.setAnsweredAt(now);
            logTime(attempt, questionId, TimeEvent.ANSWER, 0, now);
        }
        boolean markedChanged = request.markedForReview() != null && marked != isMarked(answer.getStatus());
        answer.setStatus(computeStatus(answer.getSelectedOptionKey(), marked, answer.getVisitCount()));
        if (request.markedForReview() != null && marked) logTime(attempt, questionId, TimeEvent.MARK, 0, now);
        else if (markedChanged) logTime(attempt, questionId, TimeEvent.MARK, 0, now);
        answer.setUpdatedAt(now);
        attemptAnswerRepository.save(answer);
        attempt.setLastActivityAt(now);
        attemptRepository.save(attempt);
        return response(attempt, answer, false);
    }

    @Transactional
    public AnswerSaveResponse heartbeat(UUID userId, UUID attemptId, HeartbeatRequest request) {
        TestAttempt attempt = lockOwnedAttempt(attemptId, userId);
        Instant now = Instant.now();
        AttemptAnswer answer = attemptAnswerRepository.findByAttemptIdAndQuestionId(attemptId, request.questionId())
                .orElseThrow(() -> ApiException.badRequest("QUESTION_NOT_IN_ATTEMPT", "That question is not part of this attempt."));
        if (attempt.getStatus() != AttemptStatus.IN_PROGRESS) return response(attempt, answer, true);
        if (!now.isBefore(attempt.getDeadlineAt())) {
            attempt = finalizeAttempt(attemptId, AttemptStatus.AUTO_SUBMITTED);
            return response(attempt, answer, true);
        }
        long delta = clamp(request.timeDeltaMs(), MAX_HEARTBEAT_DELTA_MS);
        if (delta > 0) {
            answer.setTimeSpentMs(answer.getTimeSpentMs() + delta);
            if (answer.getFirstViewedAt() == null) answer.setFirstViewedAt(now);
            answer.setLastViewedAt(now);
            if (answer.getStatus() == AnswerStatus.NOT_VISITED) {
                answer.setVisitCount(answer.getVisitCount() + 1);
                answer.setStatus(AnswerStatus.NOT_ANSWERED);
            }
            answer.setUpdatedAt(now);
            attemptAnswerRepository.save(answer);
            logTime(attempt, request.questionId(), TimeEvent.HEARTBEAT, delta, now);
        }
        attempt.setLastActivityAt(now);
        attemptRepository.save(attempt);
        return response(attempt, answer, false);
    }

    @Transactional
    public ResumeResponse resume(UUID userId, UUID attemptId, ResumeRequest request) {
        TestAttempt attempt = lockOwnedAttempt(attemptId, userId);
        Instant now = Instant.now();
        if (attempt.getStatus() != AttemptStatus.IN_PROGRESS) {
            return new ResumeResponse(0, attempt.getStatus().name(), true);
        }
        long hiddenMs = request == null || request.hiddenMs() == null ? 0 : request.hiddenMs();
        hiddenMs = Math.max(0, Math.min(hiddenMs, MAX_PAUSE_MS));
        if (hiddenMs > 0) {
            attempt.setDeadlineAt(attempt.getDeadlineAt().plusMillis(hiddenMs));
            attempt.setPausedMs(attempt.getPausedMs() + hiddenMs);
            attempt.setLastActivityAt(now);
            attemptRepository.save(attempt);
        }
        long remaining = Math.max(0, Duration.between(now, attempt.getDeadlineAt()).getSeconds());
        return new ResumeResponse(remaining, attempt.getStatus().name(), false);
    }

    private AnswerSaveResponse response(TestAttempt attempt, AttemptAnswer answer, boolean expired) {
        Instant now = Instant.now();
        boolean submitted = attempt.getStatus() != AttemptStatus.IN_PROGRESS;
        long remaining = submitted ? 0 : Math.max(0, Duration.between(now, attempt.getDeadlineAt()).getSeconds());
        return new AnswerSaveResponse(answer.getQuestionId(), answer.getSelectedOptionKey(), answer.getStatus(), isMarked(answer.getStatus()),
                answer.getTimeSpentMs(), answer.getVisitCount(), now, remaining, expired || submitted, attempt.getStatus().name());
    }

    private static boolean isMarked(AnswerStatus status) {
        return status == AnswerStatus.MARKED || status == AnswerStatus.ANSWERED_MARKED;
    }

    private static AnswerStatus computeStatus(String selected, boolean marked, int visits) {
        if (selected != null) return marked ? AnswerStatus.ANSWERED_MARKED : AnswerStatus.ANSWERED;
        if (marked) return AnswerStatus.MARKED;
        return visits > 0 ? AnswerStatus.NOT_ANSWERED : AnswerStatus.NOT_VISITED;
    }

    private static long clamp(Long value, long max) {
        if (value == null) return 0;
        return Math.max(0, Math.min(value, max));
    }

    private void logTime(TestAttempt attempt, UUID questionId, TimeEvent event, long deltaMs, Instant at) {
        QuestionTimeLog log = new QuestionTimeLog();
        log.setAttemptId(attempt.getId());
        log.setQuestionId(questionId);
        log.setEventType(event);
        log.setDeltaMs(deltaMs);
        log.setOccurredAt(at);
        timeLogRepository.save(log);
    }

    private TestAttempt lockOwnedAttempt(UUID attemptId, UUID userId) {
        TestAttempt attempt = attemptRepository.findByIdForUpdate(attemptId)
                .orElseThrow(() -> ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found."));
        if (!attempt.getUserId().equals(userId)) throw ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found.");
        return attempt;
    }

    // ---------- submission and scoring ----------

    @Transactional
    public SubmitResponse submit(UUID userId, UUID attemptId) {
        TestAttempt attempt = lockOwnedAttempt(attemptId, userId);
        if (attempt.getStatus() == AttemptStatus.IN_PROGRESS) {
            AttemptStatus finalStatus = Instant.now().isBefore(attempt.getDeadlineAt()) ? AttemptStatus.SUBMITTED : AttemptStatus.AUTO_SUBMITTED;
            attempt = finalizeAttempt(attemptId, finalStatus);
        }
        return new SubmitResponse(attempt.getId(), attempt.getStatus().name(), attempt.getSubmittedAt(), "/app/results/" + attempt.getId());
    }

    @Transactional
    public TestAttempt finalizeAttempt(UUID attemptId, AttemptStatus finalStatus) {
        TestAttempt attempt = attemptRepository.findByIdForUpdate(attemptId)
                .orElseThrow(() -> ApiException.notFound("ATTEMPT_NOT_FOUND", "Attempt not found."));
        if (attempt.getStatus() != AttemptStatus.IN_PROGRESS) return attempt;

        List<AttemptQuestion> attemptQuestions = attemptQuestionRepository.findByAttemptIdOrderByDisplayOrderAsc(attemptId);
        Map<UUID, AttemptAnswer> answers = attemptAnswerRepository.findByAttemptId(attemptId).stream()
                .collect(Collectors.toMap(AttemptAnswer::getQuestionId, Function.identity()));

        int attempted = 0, correct = 0, incorrect = 0, unanswered = 0;
        BigDecimal totalMarks = BigDecimal.ZERO, negativeMarks = BigDecimal.ZERO, maxMarks = BigDecimal.ZERO;
        Map<String, Map<String, Object>> subjects = new LinkedHashMap<>();
        Map<String, Map<String, Object>> topics = new LinkedHashMap<>();
        long correctMs = 0, incorrectMs = 0, unansweredMs = 0;
        Long fastestMs = null, slowestMs = null;
        UUID fastestId = null, slowestId = null;
        int fastestOrder = 0, slowestOrder = 0;
        List<Map<String, Object>> perQuestionTime = new ArrayList<>();

        for (AttemptQuestion aq : attemptQuestions) {
            Map<String, Object> snap = aq.getSnapshot();
            AttemptAnswer a = answers.get(aq.getQuestionId());
            String selected = a == null ? null : a.getSelectedOptionKey();
            long timeMs = a == null ? 0 : a.getTimeSpentMs();
            String subjectName = str(snap, "subjectName");
            String topicName = str(snap, "topicName");
            BigDecimal marks = aq.getMarks() == null ? BigDecimal.ZERO : aq.getMarks();
            BigDecimal neg = aq.getNegativeMarks() == null ? BigDecimal.ZERO : aq.getNegativeMarks();
            maxMarks = maxMarks.add(marks);

            String outcome;
            BigDecimal awarded = BigDecimal.ZERO;
            if (selected == null) {
                unanswered++;
                outcome = "UNANSWERED";
                unansweredMs += timeMs;
            } else {
                attempted++;
                if (correctKeys(snap).contains(selected)) {
                    correct++;
                    totalMarks = totalMarks.add(marks);
                    awarded = marks;
                    outcome = "CORRECT";
                    correctMs += timeMs;
                } else {
                    incorrect++;
                    negativeMarks = negativeMarks.add(neg);
                    awarded = neg.negate();
                    outcome = "INCORRECT";
                    incorrectMs += timeMs;
                }
            }
            accumulate(subjects, subjectName == null ? "General" : subjectName, outcome, marks, timeMs);
            accumulate(topics, topicName == null ? "General" : topicName, outcome, marks, timeMs);
            if (fastestMs == null || timeMs < fastestMs) {
                fastestMs = timeMs; fastestId = aq.getQuestionId(); fastestOrder = aq.getDisplayOrder();
            }
            if (slowestMs == null || timeMs > slowestMs) {
                slowestMs = timeMs; slowestId = aq.getQuestionId(); slowestOrder = aq.getDisplayOrder();
            }
            Map<String, Object> qTime = new LinkedHashMap<>();
            qTime.put("questionId", aq.getQuestionId());
            qTime.put("order", aq.getDisplayOrder());
            qTime.put("timeMs", timeMs);
            qTime.put("outcome", outcome);
            perQuestionTime.add(qTime);
        }
        BigDecimal score = totalMarks.subtract(negativeMarks).setScale(2, RoundingMode.HALF_UP);
        BigDecimal accuracy = attempted == 0 ? BigDecimal.ZERO.setScale(2)
                : BigDecimal.valueOf(correct).multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(attempted), 2, RoundingMode.HALF_UP);

        Instant now = Instant.now();
        Instant effectiveEnd = now.isAfter(attempt.getDeadlineAt()) ? attempt.getDeadlineAt() : now;
        long pausedSeconds = attempt.getPausedMs() / 1000;
        long elapsedSeconds = Math.max(0, Duration.between(attempt.getStartedAt(), effectiveEnd).getSeconds() - pausedSeconds);
        int durationSeconds = (int) Math.max(0, Duration.between(attempt.getStartedAt(), attempt.getDeadlineAt()).getSeconds() - pausedSeconds);
        int timeTakenSeconds = (int) Math.min(elapsedSeconds, durationSeconds);
        long avgMs = attemptQuestions.isEmpty() ? 0 : (timeTakenSeconds * 1000L) / attemptQuestions.size();

        Map<String, Object> timeBreakdown = new LinkedHashMap<>();
        timeBreakdown.put("correctMs", correctMs);
        timeBreakdown.put("incorrectMs", incorrectMs);
        timeBreakdown.put("unansweredMs", unansweredMs);
        timeBreakdown.put("fastestMs", fastestMs == null ? 0 : fastestMs);
        timeBreakdown.put("slowestMs", slowestMs == null ? 0 : slowestMs);
        timeBreakdown.put("fastestQuestionId", fastestId == null ? null : fastestId.toString());
        timeBreakdown.put("slowestQuestionId", slowestId == null ? null : slowestId.toString());
        timeBreakdown.put("fastestOrder", fastestOrder);
        timeBreakdown.put("slowestOrder", slowestOrder);
        timeBreakdown.put("perQuestion", perQuestionTime);

        TestResult result = new TestResult();
        result.setAttemptId(attempt.getId());
        result.setUserId(attempt.getUserId());
        result.setMockTestId(attempt.getMockTestId());
        result.setCourseId(attempt.getCourseId());
        result.setTotalQuestions(attemptQuestions.size());
        result.setAttempted(attempted);
        result.setCorrect(correct);
        result.setIncorrect(incorrect);
        result.setUnanswered(unanswered);
        result.setTotalMarks(totalMarks.setScale(2, RoundingMode.HALF_UP));
        result.setNegativeMarks(negativeMarks.setScale(2, RoundingMode.HALF_UP));
        result.setScore(score);
        result.setMaxMarks(maxMarks.setScale(2, RoundingMode.HALF_UP));
        result.setAccuracy(accuracy);
        result.setTimeTakenSeconds(timeTakenSeconds);
        result.setAvgTimePerQuestionMs(avgMs);
        result.setSubjectBreakdown(new LinkedHashMap<>(subjects));
        result.setTopicBreakdown(new LinkedHashMap<>(topics));
        result.setTimeBreakdown(timeBreakdown);
        result.setCalculatedAt(now);
        resultRepository.save(result);

        attempt.setStatus(finalStatus);
        attempt.setSubmittedAt(now);
        attempt.setUpdatedAt(now);
        attempt.setMaxMarks(maxMarks.setScale(2, RoundingMode.HALF_UP));
        attemptRepository.save(attempt);

        notificationService.create(attempt.getUserId(), "Result available — " + attempt.getTestSnapshot().get("testTitle"),
                "You scored " + score.stripTrailingZeros().toPlainString() + " out of " + maxMarks.stripTrailingZeros().toPlainString() +
                        " marks. Open the result to review every question.", "RESULT", "/app/results/" + attempt.getId());
        return attempt;
    }

    private void accumulate(Map<String, Map<String, Object>> target, String key, String outcome, BigDecimal marks, long timeMs) {
        Map<String, Object> bucket = target.computeIfAbsent(key, k -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("total", 0);
            m.put("correct", 0);
            m.put("incorrect", 0);
            m.put("unanswered", 0);
            m.put("marksTotal", BigDecimal.ZERO);
            m.put("marksScored", BigDecimal.ZERO);
            m.put("timeMs", 0L);
            return m;
        });
        bucket.put("total", (Integer) bucket.get("total") + 1);
        bucket.put("timeMs", (Long) bucket.get("timeMs") + timeMs);
        bucket.put("marksTotal", ((BigDecimal) bucket.get("marksTotal")).add(marks));
        switch (outcome) {
            case "CORRECT" -> {
                bucket.put("correct", (Integer) bucket.get("correct") + 1);
                bucket.put("marksScored", ((BigDecimal) bucket.get("marksScored")).add(marks));
            }
            case "INCORRECT" -> bucket.put("incorrect", (Integer) bucket.get("incorrect") + 1);
            default -> bucket.put("unanswered", (Integer) bucket.get("unanswered") + 1);
        }
        int total = (Integer) bucket.get("total");
        int correct = (Integer) bucket.get("correct");
        bucket.put("accuracy", total == 0 ? 0.0 : BigDecimal.valueOf(correct * 100.0 / total).setScale(2, RoundingMode.HALF_UP).doubleValue());
    }

    // ---------- results and review ----------

    @Transactional
    public TestResult ensureResult(TestAttempt attempt) {
        return resultRepository.findByAttemptId(attempt.getId()).orElseGet(() -> {
            finalizeAttempt(attempt.getId(), attempt.getStatus() == AttemptStatus.AUTO_SUBMITTED ? AttemptStatus.AUTO_SUBMITTED : AttemptStatus.SUBMITTED);
            return resultRepository.findByAttemptId(attempt.getId()).orElseThrow(() -> new IllegalStateException("Result could not be calculated"));
        });
    }

    private int countParticipants(UUID mockTestId) {
        Long value = jdbc.queryForObject("select count(*) from test_results where mock_test_id = ?", Long.class, mockTestId);
        return value == null ? 0 : value.intValue();
    }

    @Transactional
    public ResultView getResult(UUID userId, UUID attemptId) {
        TestAttempt attempt = ownedAttempt(attemptId, userId);
        if (attempt.getStatus() == AttemptStatus.IN_PROGRESS) {
            if (!Instant.now().isBefore(attempt.getDeadlineAt())) {
                attempt = finalizeAttempt(attemptId, AttemptStatus.AUTO_SUBMITTED);
            } else {
                throw ApiException.conflict("RESULT_NOT_READY", "Submit the test to see your result.");
            }
        }
        TestResult result = ensureResult(attempt);
        List<AttemptQuestion> questions = attemptQuestionRepository.findByAttemptIdOrderByDisplayOrderAsc(attemptId);
        Map<UUID, AttemptAnswer> answers = attemptAnswerRepository.findByAttemptId(attemptId).stream()
                .collect(Collectors.toMap(AttemptAnswer::getQuestionId, Function.identity()));
        List<ReviewQuestion> review = new ArrayList<>();
        for (AttemptQuestion aq : questions) {
            Map<String, Object> snap = aq.getSnapshot();
            AttemptAnswer a = answers.get(aq.getQuestionId());
            String selected = a == null ? null : a.getSelectedOptionKey();
            List<String> keys = correctKeys(snap);
            String status;
            BigDecimal awarded;
            if (selected == null) {
                status = "UNANSWERED";
                awarded = BigDecimal.ZERO;
            } else if (keys.contains(selected)) {
                status = "CORRECT";
                awarded = aq.getMarks();
            } else {
                status = "INCORRECT";
                awarded = aq.getNegativeMarks().negate();
            }
            review.add(new ReviewQuestion(aq.getDisplayOrder(), aq.getQuestionId(), str(snap, "questionText"), str(snap, "questionImageUrl"),
                    optionViews(snap), selected, keys, status, awarded, aq.getMarks(), aq.getNegativeMarks(),
                    a == null ? 0 : a.getTimeSpentMs(), a == null ? 0 : a.getVisitCount(),
                    a != null && isMarked(a.getStatus()), str(snap, "explanation"), str(snap, "subjectName"), str(snap, "topicName"),
                    str(snap, "difficulty"), str(snap, "language"), str(snap, "sourceRef")));
        }
        long better = resultRepository.countBetterThan(attempt.getMockTestId(), result.getScore(), result.getAccuracy(), result.getTimeTakenSeconds());
        int rank = (int) better + 1;
        int participants = Math.max(rank, countParticipants(attempt.getMockTestId()));
        BigDecimal percentile = participants <= 1 ? new BigDecimal("100.00")
                : BigDecimal.valueOf(participants - rank).multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(participants - 1), 2, RoundingMode.HALF_UP);
        Map<String, Object> testSnap = attempt.getTestSnapshot();
        return new ResultView(attempt.getId(), attempt.getMockTestId(), String.valueOf(testSnap.get("testTitle")), attempt.getCourseId(),
                String.valueOf(testSnap.get("courseName")), attempt.getStatus().name(), attempt.getStartedAt(), attempt.getSubmittedAt(),
                result.getTotalQuestions(), result.getAttempted(), result.getCorrect(), result.getIncorrect(), result.getUnanswered(),
                result.getTotalMarks(), result.getNegativeMarks(), result.getScore(), result.getMaxMarks(), result.getAccuracy(),
                result.getTimeTakenSeconds(), result.getAvgTimePerQuestionMs(), result.getSubjectBreakdown(), result.getTopicBreakdown(),
                result.getTimeBreakdown(), rank, participants, percentile, review);
    }

    @Transactional
    public List<ResultSummary> listMyResults(UUID userId) {
        // Auto-finalize any expired attempts before listing.
        for (TestAttempt attempt : attemptRepository.findByUserIdAndStatusOrderByStartedAtDesc(userId, AttemptStatus.IN_PROGRESS)) {
            if (!Instant.now().isBefore(attempt.getDeadlineAt())) finalizeAttempt(attempt.getId(), AttemptStatus.AUTO_SUBMITTED);
        }
        List<TestResult> results = resultRepository.findByUserIdOrderByCalculatedAtDesc(userId);
        Map<UUID, TestAttempt> attempts = new HashMap<>();
        attemptRepository.findByUserIdOrderByStartedAtDesc(userId).forEach(a -> attempts.put(a.getId(), a));
        Map<UUID, Integer> participantsCache = new HashMap<>();
        List<ResultSummary> list = new ArrayList<>();
        for (TestResult r : results) {
            TestAttempt attempt = attempts.get(r.getAttemptId());
            if (attempt == null) continue;
            long better = resultRepository.countBetterThan(r.getMockTestId(), r.getScore(), r.getAccuracy(), r.getTimeTakenSeconds());
            int participants = participantsCache.computeIfAbsent(r.getMockTestId(), this::countParticipants);
            Map<String, Object> snap = attempt.getTestSnapshot();
            list.add(new ResultSummary(r.getAttemptId(), r.getMockTestId(), String.valueOf(snap.get("testTitle")), r.getCourseId(),
                    String.valueOf(snap.get("courseName")), r.getScore(), r.getMaxMarks(), r.getAccuracy(), r.getCorrect(),
                    r.getIncorrect(), r.getUnanswered(), r.getTotalQuestions(), r.getTimeTakenSeconds(), attempt.getSubmittedAt(),
                    attempt.getStatus().name(), (int) better + 1, Math.max(participants, (int) better + 1)));
        }
        return list;
    }

    /** Returns true when the user has an in-progress attempt that contains this question. */
    public boolean hasQuestionInActiveAttempt(UUID userId, UUID questionId) {
        Long count = jdbc.queryForObject("""
                select count(*) from test_attempts a
                join attempt_questions aq on aq.attempt_id = a.id
                where a.user_id = ? and a.status = 'IN_PROGRESS' and aq.question_id = ?
                """, Long.class, userId, questionId);
        return count != null && count > 0;
    }
}
