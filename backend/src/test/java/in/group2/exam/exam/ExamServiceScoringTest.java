package in.group2.exam.exam;

import in.group2.exam.access.AccessService;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.catalog.MockTestRepository;
import in.group2.exam.catalog.SubjectRepository;
import in.group2.exam.catalog.TopicRepository;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.common.Enums.AnswerStatus;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.question.QuestionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ExamServiceScoringTest {

    @Mock private MockTestRepository mockTestRepository;
    @Mock private CourseRepository courseRepository;
    @Mock private QuestionRepository questionRepository;
    @Mock private SubjectRepository subjectRepository;
    @Mock private TopicRepository topicRepository;
    @Mock private TestAttemptRepository attemptRepository;
    @Mock private AttemptQuestionRepository attemptQuestionRepository;
    @Mock private AttemptAnswerRepository attemptAnswerRepository;
    @Mock private QuestionTimeLogRepository timeLogRepository;
    @Mock private TestResultRepository resultRepository;
    @Mock private AccessService accessService;
    @Mock private NotificationService notificationService;
    @Mock private JdbcTemplate jdbc;

    @InjectMocks
    private ExamService examService;

    private final UUID attemptId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final UUID testId = UUID.randomUUID();

    private AttemptQuestion question(int order, UUID questionId, String subject, String... correctKeys) {
        AttemptQuestion aq = new AttemptQuestion();
        aq.setId((long) order);
        aq.setAttemptId(attemptId);
        aq.setQuestionId(questionId);
        aq.setDisplayOrder(order);
        aq.setMarks(new BigDecimal("1.00"));
        aq.setNegativeMarks(new BigDecimal("0.25"));
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("subjectName", subject);
        snapshot.put("topicName", subject + " basics");
        snapshot.put("correctKeys", new ArrayList<>(List.of(correctKeys)));
        aq.setSnapshot(snapshot);
        return aq;
    }

    private AttemptAnswer answer(UUID questionId, String selectedKey, long timeMs) {
        AttemptAnswer a = new AttemptAnswer();
        a.setAttemptId(attemptId);
        a.setQuestionId(questionId);
        a.setSelectedOptionKey(selectedKey);
        a.setStatus(selectedKey == null ? AnswerStatus.NOT_ANSWERED : AnswerStatus.ANSWERED);
        a.setTimeSpentMs(timeMs);
        return a;
    }

    private TestAttempt inProgressAttempt() {
        TestAttempt attempt = new TestAttempt();
        attempt.setId(attemptId);
        attempt.setUserId(userId);
        attempt.setMockTestId(testId);
        attempt.setCourseId(UUID.randomUUID());
        attempt.setStatus(AttemptStatus.IN_PROGRESS);
        attempt.setStartedAt(Instant.now().minusSeconds(120));
        attempt.setDeadlineAt(Instant.now().plusSeconds(900));
        Map<String, Object> testSnapshot = new LinkedHashMap<>();
        testSnapshot.put("testTitle", "Scoring Test");
        attempt.setTestSnapshot(testSnapshot);
        return attempt;
    }

    @Test
    void finalizeAttemptScoresWithNegativeMarkingUnansweredAndMultiCorrectKeys() {
        TestAttempt attempt = inProgressAttempt();
        UUID q1 = UUID.randomUUID(), q2 = UUID.randomUUID(), q3 = UUID.randomUUID(), q4 = UUID.randomUUID(), q5 = UUID.randomUUID();
        List<AttemptQuestion> questions = List.of(
                question(1, q1, "Polity", "A"),
                question(2, q2, "Polity", "B"),
                question(3, q3, "History", "C"),
                question(4, q4, "Polity", "C", "D"),
                question(5, q5, "History", "A"));
        List<AttemptAnswer> answers = List.of(
                answer(q1, "A", 12_000),   // correct: +1.00
                answer(q2, "A", 5_000),    // incorrect: -0.25
                answer(q3, null, 2_000),   // unanswered: 0
                answer(q4, "D", 8_000),    // correct (multi-key): +1.00
                answer(q5, "B", 9_000));   // incorrect: -0.25

        when(attemptRepository.findByIdForUpdate(attemptId)).thenReturn(Optional.of(attempt));
        when(attemptQuestionRepository.findByAttemptIdOrderByDisplayOrderAsc(attemptId)).thenReturn(questions);
        when(attemptAnswerRepository.findByAttemptId(attemptId)).thenReturn(answers);
        when(attemptRepository.save(any(TestAttempt.class))).thenAnswer(inv -> inv.getArgument(0));
        when(resultRepository.save(any(TestResult.class))).thenAnswer(inv -> inv.getArgument(0));

        TestAttempt finished = examService.finalizeAttempt(attemptId, AttemptStatus.SUBMITTED);

        ArgumentCaptor<TestResult> resultCaptor = ArgumentCaptor.forClass(TestResult.class);
        verify(resultRepository).save(resultCaptor.capture());
        TestResult result = resultCaptor.getValue();

        assertEquals(AttemptStatus.SUBMITTED, finished.getStatus());
        assertNotNull(finished.getSubmittedAt());
        assertEquals(5, result.getTotalQuestions());
        assertEquals(4, result.getAttempted());
        assertEquals(2, result.getCorrect());
        assertEquals(2, result.getIncorrect());
        assertEquals(1, result.getUnanswered());
        assertEquals(0, new BigDecimal("2.00").compareTo(result.getTotalMarks()));
        assertEquals(0, new BigDecimal("0.50").compareTo(result.getNegativeMarks()));
        assertEquals(0, new BigDecimal("1.50").compareTo(result.getScore()));
        assertEquals(0, new BigDecimal("5.00").compareTo(result.getMaxMarks()));
        assertEquals(0, new BigDecimal("50.00").compareTo(result.getAccuracy()));
        assertEquals(0, new BigDecimal("5.00").compareTo(finished.getMaxMarks()));
        assertTrue(result.getSubjectBreakdown().containsKey("Polity"));
        assertTrue(result.getSubjectBreakdown().containsKey("History"));
        assertEquals(120, result.getTimeTakenSeconds(), 2);
        assertTrue(result.getTimeBreakdown().containsKey("perQuestion"));

        verify(notificationService).create(eq(userId), contains("Result available"), contains("1.5 out of 5"), eq("RESULT"), eq("/app/results/" + attemptId));
    }

    @Test
    void finalizeAttemptIsIdempotentOnceAttemptIsNoLongerInProgress() {
        TestAttempt attempt = inProgressAttempt();
        attempt.setStatus(AttemptStatus.SUBMITTED);
        attempt.setSubmittedAt(Instant.now().minusSeconds(10));
        when(attemptRepository.findByIdForUpdate(attemptId)).thenReturn(Optional.of(attempt));

        TestAttempt result = examService.finalizeAttempt(attemptId, AttemptStatus.SUBMITTED);

        assertSame(attempt, result);
        verify(attemptRepository, never()).save(any());
        verifyNoInteractions(attemptQuestionRepository, attemptAnswerRepository, resultRepository, notificationService);
    }

    @Test
    void finalizeAttemptRejectsUnknownAttempt() {
        when(attemptRepository.findByIdForUpdate(attemptId)).thenReturn(Optional.empty());
        var ex = assertThrows(in.group2.exam.common.ApiException.class,
                () -> examService.finalizeAttempt(attemptId, AttemptStatus.SUBMITTED));
        assertEquals("ATTEMPT_NOT_FOUND", ex.getCode());
    }
}
