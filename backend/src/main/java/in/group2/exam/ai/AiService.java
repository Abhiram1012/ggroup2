package in.group2.exam.ai;

import in.group2.exam.access.AccessService;
import in.group2.exam.ai.AiDtos.*;
import in.group2.exam.ai.AiProvider.*;
import in.group2.exam.catalog.CatalogService;
import in.group2.exam.catalog.Subject;
import in.group2.exam.catalog.SubjectRepository;
import in.group2.exam.catalog.TopicRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.ExplanationKind;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.common.Enums.ReviewStatus;
import in.group2.exam.common.RateLimitService;
import in.group2.exam.config.AppProperties;
import in.group2.exam.exam.ExamDtos;
import in.group2.exam.exam.ExamService;
import in.group2.exam.question.Question;
import in.group2.exam.question.QuestionExplanation;
import in.group2.exam.question.QuestionExplanationRepository;
import in.group2.exam.question.QuestionOption;
import in.group2.exam.question.QuestionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;

import static in.group2.exam.ai.AiDtos.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiService {
    private final AppProperties properties;
    private final CatalogService catalogService;
    private final QuestionRepository questionRepository;
    private final SubjectRepository subjectRepository;
    private final TopicRepository topicRepository;
    private final QuestionExplanationRepository explanationRepository;
    private final AiUsageLogRepository usageLogRepository;
    private final AiExplanationReportRepository reportRepository;
    private final AccessService accessService;
    private final ExamService examService;
    private final RateLimitService rateLimitService;
    private final LocalStudyProvider localProvider;
    private final OpenAiCompatibleProvider remoteProvider;
    private final JdbcTemplate jdbc;

    // ---------- provider selection and limits ----------

    private AiProvider selectProvider() {
        String configured = catalogService.setting("ai.provider", "auto").trim().toLowerCase();
        boolean hasKey = properties.getAi().getApiKey() != null && !properties.getAi().getApiKey().isBlank();
        if ("local".equals(configured)) return localProvider;
        if (hasKey) return remoteProvider;
        if (("openai".equals(configured) || "remote".equals(configured)) && !properties.isDevMode()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_NOT_CONFIGURED", "The AI provider is not configured. Please contact support.");
        }
        return localProvider;
    }

    private void checkStudentAiLimits(UUID userId) {
        rateLimitService.check("ai-hour:" + userId, properties.getSecurity().getAiRequestsPerHour(), Duration.ofHours(1),
                "You have reached the AI request limit for this hour. Please try again later.");
        Instant monthStart = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        int monthlyLimit = intSetting("ai.monthlyRequestLimit", 2000);
        if (usageLogRepository.countByUserIdAndCreatedAtAfterAndSuccessTrue(userId, monthStart) >= monthlyLimit) {
            throw ApiException.tooMany("AI_MONTHLY_LIMIT", "You have reached your monthly AI request limit.");
        }
        long globalToday = usageLogRepository.countByCreatedAtAfterAndSuccessTrue(Instant.now().minus(Duration.ofHours(24)));
        if (globalToday >= properties.getSecurity().getAiGlobalDailyLimit()) {
            throw ApiException.tooMany("AI_DAILY_LIMIT", "The AI service is very busy today. Please try again later.");
        }
    }

    private int intSetting(String key, int fallback) {
        try {
            return Integer.parseInt(catalogService.setting(key, String.valueOf(fallback)));
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    // ---------- question context ----------

    private QuestionContext questionContext(Question q, String language) {
        Subject subject = subjectRepository.findById(q.getSubjectId()).orElse(null);
        String subjectName = subject == null ? "General Studies" : subject.getName();
        String topicName = q.getTopicId() == null ? "General" : topicRepository.findById(q.getTopicId()).map(t -> t.getName()).orElse("General");
        List<OptionContext> options = q.getOptions().stream().sorted(Comparator.comparingInt(QuestionOption::getSortOrder))
                .map(o -> new OptionContext(o.getOptionKey(), o.getOptionText())).toList();
        List<String> correct = q.getOptions().stream().filter(QuestionOption::isCorrect).map(QuestionOption::getOptionKey).sorted().toList();
        return new QuestionContext(q.getQuestionText(), options, correct, q.getExplanation(), subjectName, topicName, q.getDifficulty().name(), q.getSourceRef(), language);
    }

    private boolean hasSubmittedAttemptWithQuestion(UUID userId, UUID questionId) {
        Long count = jdbc.queryForObject("""
                select count(*) from test_attempts a join attempt_questions aq on aq.attempt_id = a.id
                where a.user_id = ? and a.status in ('SUBMITTED', 'AUTO_SUBMITTED') and aq.question_id = ?
                """, Long.class, userId, questionId);
        return count != null && count > 0;
    }

    /** Ensures the student may see content for this question and is not in a live exam that contains it. */
    private Question requireQuestionForStudent(UUID userId, UUID questionId) {
        Question q = questionRepository.findByIdAndDeletedAtIsNull(questionId)
                .filter(question -> question.getStatus() == QuestionStatus.APPROVED)
                .orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        if (examService.hasQuestionInActiveAttempt(userId, questionId)) {
            throw ApiException.conflict("LIVE_EXAM_IN_PROGRESS", "Explanations and the AI tutor are locked while a test containing this question is in progress.");
        }
        UUID courseId = subjectRepository.findById(q.getSubjectId()).map(Subject::getCourseId).orElse(null);
        boolean allowed = (courseId != null && accessService.hasAccess(userId, courseId)) || hasSubmittedAttemptWithQuestion(userId, questionId);
        if (!allowed) {
            throw ApiException.forbidden("COURSE_ACCESS_REQUIRED", "You need access to this course, or a submitted attempt that included this question.");
        }
        return q;
    }

    // ---------- usage logging ----------

    private void logUsage(UUID userId, String feature, String provider, String model, UUID questionId, String language,
                          int promptTokens, int completionTokens, int latencyMs, boolean success, String error) {
        try {
            AiUsageLog entry = new AiUsageLog();
            entry.setUserId(userId);
            entry.setFeature(feature);
            entry.setProvider(provider);
            entry.setModel(model);
            entry.setQuestionId(questionId);
            entry.setLanguage(language);
            entry.setPromptTokens(promptTokens);
            entry.setCompletionTokens(completionTokens);
            BigDecimal cost = BigDecimal.valueOf(promptTokens).divide(BigDecimal.valueOf(1_000_000), 9, RoundingMode.HALF_UP)
                    .multiply(properties.getAi().getInputCostPerMillion())
                    .add(BigDecimal.valueOf(completionTokens).divide(BigDecimal.valueOf(1_000_000), 9, RoundingMode.HALF_UP)
                            .multiply(properties.getAi().getOutputCostPerMillion()))
                    .setScale(6, RoundingMode.HALF_UP);
            entry.setEstimatedCostUsd(cost);
            entry.setLatencyMs(latencyMs);
            entry.setSuccess(success);
            entry.setErrorMessage(error == null ? null : error.substring(0, Math.min(error.length(), 490)));
            usageLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Could not write AI usage log: {}", ex.getMessage());
        }
    }

    private AiResult callWithFallback(AiProvider primary, java.util.function.Supplier<AiResult> remoteCall, java.util.function.Supplier<AiResult> localCall,
                                      UUID userId, String feature, UUID questionId, String language) {
        long start = System.currentTimeMillis();
        try {
            AiResult result = remoteCall.get();
            logUsage(userId, feature, result.provider(), result.model(), questionId, language, result.promptTokens(), result.completionTokens(),
                    (int) (System.currentTimeMillis() - start), true, null);
            return result;
        } catch (Exception ex) {
            log.warn("AI {} failed for user {}: {}", feature, userId, ex.getMessage());
            logUsage(userId, feature, primary.provider(), "unknown", questionId, language, 0, 0,
                    (int) (System.currentTimeMillis() - start), false, ex.getMessage());
            if (!primary.remote()) throw new ApiException(HttpStatus.BAD_GATEWAY, "AI_UNAVAILABLE", "The study guide could not be generated. Please try again.");
        }
        long fallbackStart = System.currentTimeMillis();
        AiResult fallback = localCall.get();
        logUsage(userId, feature + "_FALLBACK", fallback.provider(), fallback.model(), questionId, language, fallback.promptTokens(), fallback.completionTokens(),
                (int) (System.currentTimeMillis() - fallbackStart), true, null);
        return fallback;
    }

    // ---------- explanations ----------

    public ExplanationView explanationForStudent(UUID userId, UUID questionId, String language) {
        String lang = "te".equalsIgnoreCase(language) ? "te" : "en";
        Question q = requireQuestionForStudent(userId, questionId);
        Optional<QuestionExplanation> existing = explanationRepository.findByQuestionIdAndLanguage(questionId, lang);
        if (existing.isPresent() && existing.get().getStatus() == ReviewStatus.APPROVED) {
            return toView(existing.get(), true);
        }
        checkStudentAiLimits(userId);
        return toView(generateAndSave(q, lang, userId), false);
    }

    @Transactional
    public ExplanationView generateForAdmin(UUID actorId, UUID questionId, String language) {
        String lang = "te".equalsIgnoreCase(language) ? "te" : "en";
        Question q = questionRepository.findByIdAndDeletedAtIsNull(questionId)
                .orElseThrow(() -> ApiException.notFound("QUESTION_NOT_FOUND", "Question not found."));
        return toView(generateAndSave(q, lang, actorId), false);
    }

    private QuestionExplanation generateAndSave(Question q, String lang, UUID userId) {
        QuestionContext ctx = questionContext(q, lang);
        AiProvider primary = selectProvider();
        AiResult result = callWithFallback(primary, () -> primary.explain(ctx, lang), () -> localProvider.explain(ctx, lang),
                userId, "EXPLANATION", q.getId(), lang);
        Instant now = Instant.now();
        QuestionExplanation entity = explanationRepository.findByQuestionIdAndLanguage(q.getId(), lang).orElse(null);
        if (entity == null) {
            entity = new QuestionExplanation();
            entity.setQuestionId(q.getId());
            entity.setLanguage(lang);
            entity.setCreatedAt(now);
        }
        entity.setKind(ExplanationKind.AI);
        entity.setBody(result.content());
        entity.setProvider(result.provider());
        entity.setModel(result.model());
        entity.setAiGenerated(result.aiGenerated());
        entity.setStatus(ReviewStatus.APPROVED);
        entity.setGeneratedBy(userId);
        entity.setUpdatedAt(now);
        return explanationRepository.save(entity);
    }

    private ExplanationView toView(QuestionExplanation e, boolean cached) {
        return new ExplanationView(e.getId(), e.getQuestionId(), e.getLanguage(), e.getBody(), e.getProvider(), e.getModel(),
                e.isAiGenerated(), e.getKind().name(), e.getStatus().name(), cached, e.getCreatedAt(), e.getUpdatedAt());
    }

    // ---------- tutor ----------

    public TutorResponse tutor(UUID userId, TutorRequest request) {
        String lang = "te".equalsIgnoreCase(request.language()) ? "te" : "en";
        checkStudentAiLimits(userId);
        String weakTopics = "";
        if (request.attemptId() != null) {
            ExamDtos.ResultView result = examService.getResult(userId, request.attemptId());
            weakTopics = weakTopicsFrom(result);
        }
        QuestionContext qCtx = null;
        if (request.questionId() != null) {
            Question q = requireQuestionForStudent(userId, request.questionId());
            qCtx = questionContext(q, lang);
        }
        List<ChatTurn> history = new ArrayList<>();
        if (request.history() != null) {
            request.history().stream()
                    .filter(t -> t != null && t.role() != null && t.content() != null)
                    .filter(t -> "user".equalsIgnoreCase(t.role()) || "assistant".equalsIgnoreCase(t.role()))
                    .skip(Math.max(0, request.history().size() - 8))
                    .forEach(t -> history.add(new ChatTurn(t.role().toLowerCase(), t.content().substring(0, Math.min(t.content().length(), 2000)))));
        }
        TutorContext ctx = new TutorContext(request.message().trim(), history, lang, weakTopics, qCtx);
        AiProvider primary = selectProvider();
        AiResult result = callWithFallback(primary, () -> primary.tutor(ctx), () -> localProvider.tutor(ctx),
                userId, "TUTOR", request.questionId(), lang);
        boolean fallback = primary.remote() && !result.aiGenerated();
        List<String> suggestions = "te".equals(lang)
                ? List.of("ఈ భావనను సులభంగా వివరించండి", "ఇలాంటి 3 ప్రాక్టీస్ ప్రశ్నలు ఇవ్వండి", "నా బలహీన అంశాలపై అభ్యాస ప్రణాళిక ఇవ్వండి")
                : List.of("Explain this concept more simply", "Give me 3 similar practice questions", "Make a revision plan for my weak topics");
        return new TutorResponse(result.content(), result.provider(), result.model(), result.aiGenerated(), fallback, suggestions);
    }

    private String weakTopicsFrom(ExamDtos.ResultView result) {
        List<String> weak = new ArrayList<>();
        for (Map.Entry<String, Object> entry : result.topicBreakdown().entrySet()) {
            if (entry.getValue() instanceof Map<?, ?> m) {
                double accuracy = m.get("accuracy") instanceof Number n ? n.doubleValue() : 100;
                int total = m.get("total") instanceof Number n ? n.intValue() : 0;
                if (total > 0 && accuracy < 60) weak.add(entry.getKey() + " (" + accuracy + "%, " + m.get("correct") + "/" + total + ")");
            }
        }
        if (weak.isEmpty()) {
            for (Map.Entry<String, Object> entry : result.subjectBreakdown().entrySet()) {
                if (entry.getValue() instanceof Map<?, ?> m) {
                    double accuracy = m.get("accuracy") instanceof Number n ? n.doubleValue() : 100;
                    int total = m.get("total") instanceof Number n ? n.intValue() : 0;
                    if (total > 0 && accuracy < 70) weak.add(entry.getKey() + " (" + accuracy + "%, " + m.get("correct") + "/" + total + ")");
                }
            }
        }
        return String.join("; ", weak.subList(0, Math.min(weak.size(), 6)));
    }

    // ---------- reports and admin review ----------

    @Transactional
    public Map<String, String> reportExplanation(UUID userId, UUID explanationId, String reason) {
        rateLimitService.check("ai-report:" + userId, 10, Duration.ofHours(1), "Too many reports submitted. Please try again later.");
        explanationRepository.findById(explanationId).orElseThrow(() -> ApiException.notFound("EXPLANATION_NOT_FOUND", "Explanation not found."));
        AiExplanationReport report = new AiExplanationReport();
        report.setExplanationId(explanationId);
        report.setUserId(userId);
        report.setReason(reason.trim());
        reportRepository.save(report);
        return Map.of("message", "Thank you. Our content team will review this explanation.");
    }

    public List<ExplanationAdminView> adminList(String status) {
        List<QuestionExplanation> list;
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) list = explanationRepository.findAllByOrderByUpdatedAtDesc();
        else list = explanationRepository.findByStatusOrderByUpdatedAtDesc(ReviewStatus.valueOf(status.toUpperCase()));
        Map<UUID, String> questionTexts = new HashMap<>();
        List<ExplanationAdminView> views = new ArrayList<>();
        for (QuestionExplanation e : list) {
            String text = questionTexts.computeIfAbsent(e.getQuestionId(), id -> questionRepository.findById(id).map(Question::getQuestionText).orElse("(question removed)"));
            views.add(new ExplanationAdminView(e.getId(), e.getQuestionId(), text, e.getLanguage(), e.getBody(), e.getProvider(), e.getModel(),
                    e.isAiGenerated(), e.getKind().name(), e.getStatus().name(), e.getReviewedBy(), e.getReviewedAt(), e.getCreatedAt(), e.getUpdatedAt()));
        }
        return views;
    }

    @Transactional
    public ExplanationAdminView adminUpdate(UUID actorId, UUID explanationId, AdminExplanationUpdate request) {
        QuestionExplanation e = explanationRepository.findById(explanationId).orElseThrow(() -> ApiException.notFound("EXPLANATION_NOT_FOUND", "Explanation not found."));
        e.setBody(request.body().trim());
        e.setStatus(request.status());
        e.setReviewedBy(actorId);
        e.setReviewedAt(Instant.now());
        e.setUpdatedAt(Instant.now());
        if (e.getKind() == ExplanationKind.AI && request.status() == ReviewStatus.APPROVED) e.setKind(ExplanationKind.ADMIN);
        explanationRepository.save(e);
        String text = questionRepository.findById(e.getQuestionId()).map(Question::getQuestionText).orElse("(question removed)");
        return new ExplanationAdminView(e.getId(), e.getQuestionId(), text, e.getLanguage(), e.getBody(), e.getProvider(), e.getModel(),
                e.isAiGenerated(), e.getKind().name(), e.getStatus().name(), e.getReviewedBy(), e.getReviewedAt(), e.getCreatedAt(), e.getUpdatedAt());
    }

    public List<ReportView> adminReports() {
        return reportRepository.findAllByOrderByCreatedAtDesc().stream().map(r -> {
            QuestionExplanation e = explanationRepository.findById(r.getExplanationId()).orElse(null);
            String qText = e == null ? "(removed)" : questionRepository.findById(e.getQuestionId()).map(Question::getQuestionText).orElse("(question removed)");
            return new ReportView(r.getId(), r.getExplanationId(), e == null ? null : e.getQuestionId(), qText, r.getReason(), r.getStatus(), r.getResolutionNote(), r.getCreatedAt());
        }).toList();
    }

    @Transactional
    public ReportView adminResolveReport(UUID actorId, UUID reportId, String status, String note) {
        AiExplanationReport r = reportRepository.findById(reportId).orElseThrow(() -> ApiException.notFound("REPORT_NOT_FOUND", "Report not found."));
        if (status == null || (!status.equals("RESOLVED") && !status.equals("DISMISSED") && !status.equals("OPEN"))) {
            throw ApiException.badRequest("INVALID_STATUS", "Status must be OPEN, RESOLVED or DISMISSED.");
        }
        r.setStatus(status);
        r.setResolutionNote(note);
        if (!"OPEN".equals(status)) {
            r.setResolvedBy(actorId);
            r.setResolvedAt(Instant.now());
        }
        reportRepository.save(r);
        QuestionExplanation e = explanationRepository.findById(r.getExplanationId()).orElse(null);
        String qText = e == null ? "(removed)" : questionRepository.findById(e.getQuestionId()).map(Question::getQuestionText).orElse("(question removed)");
        return new ReportView(r.getId(), r.getExplanationId(), e == null ? null : e.getQuestionId(), qText, r.getReason(), r.getStatus(), r.getResolutionNote(), r.getCreatedAt());
    }

    public UsageSummary adminUsage() {
        Instant now = Instant.now();
        Instant monthStart = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        long last24h = usageLogRepository.countByCreatedAtAfterAndSuccessTrue(now.minus(Duration.ofHours(24)));
        long month = usageLogRepository.countByCreatedAtAfterAndSuccessTrue(monthStart);
        long total = usageLogRepository.count();
        BigDecimal cost = usageLogRepository.sumCostSince(monthStart);
        long prompt = 0, completion = 0;
        List<Object[]> tokens = usageLogRepository.sumTokensSince(monthStart);
        if (tokens != null && !tokens.isEmpty() && tokens.get(0) != null) {
            Object[] row = tokens.get(0);
            prompt = row[0] instanceof Number n ? n.longValue() : 0;
            completion = row[1] instanceof Number n ? n.longValue() : 0;
        }
        return new UsageSummary(last24h, month, total, cost == null ? BigDecimal.ZERO : cost, prompt, completion, usageLogRepository.findTop50ByOrderByCreatedAtDesc());
    }
}
