package in.group2.exam.ai;

import in.group2.exam.catalog.CatalogService;
import in.group2.exam.common.ApiException;
import in.group2.exam.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Calls any OpenAI-compatible /chat/completions endpoint. The API key stays on the server.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OpenAiCompatibleProvider implements AiProvider {
    private final AppProperties properties;
    private final CatalogService catalogService;

    @Override
    public String provider() {
        return "openai-compatible";
    }

    @Override
    public boolean remote() {
        return true;
    }

    private String model() {
        String configured = catalogService.setting("ai.model", properties.getAi().getModel());
        return configured == null || configured.isBlank() ? properties.getAi().getModel() : configured.trim();
    }

    @Override
    public AiResult explain(QuestionContext ctx, String language) {
        String system = """
                You are a careful Indian competitive examination tutor for APPSC Group 2.
                Use ONLY the supplied approved question, options, official answer key and official explanation.
                NEVER change or dispute the official correct answer. If the official explanation is missing, explain using well-established facts and say what is being tested.
                Be accurate, concise and exam-oriented. Do not invent facts, dates or schemes.
                Reply in the requested language. For Telugu, use clear Telugu with English technical terms in brackets where useful.
                Use these short markdown headings: Correct answer, Why the other options are wrong, Key concepts, Exam tip.
                """;
        StringBuilder user = new StringBuilder();
        user.append("Requested language: ").append("te".equalsIgnoreCase(language) ? "Telugu (తెలుగు)" : "Simple English").append("\n");
        user.append("Subject: ").append(ctx.subject()).append("\nTopic: ").append(ctx.topic()).append("\nDifficulty: ").append(ctx.difficulty()).append("\n");
        if (ctx.sourceRef() != null) user.append("Reference: ").append(ctx.sourceRef()).append("\n");
        user.append("\nQuestion:\n").append(ctx.questionText()).append("\n\nOptions:\n");
        for (OptionContext o : ctx.options()) user.append(o.key()).append(". ").append(o.text()).append("\n");
        user.append("\nOFFICIAL answer key: ").append(String.join(", ", ctx.correctKeys())).append("\n");
        user.append("Official explanation (may be empty): ").append(ctx.officialExplanation() == null ? "" : ctx.officialExplanation()).append("\n");
        user.append("\nExplain the correct answer, why each other option is wrong, key concepts and one exam tip.");
        return chat(system, user.toString(), properties.getAi().getMaxOutputTokens());
    }

    @Override
    public AiResult tutor(TutorContext ctx) {
        String system = """
                You are group2.in's study coach for APPSC Group 2 aspirants.
                Be encouraging, accurate and concise (under 350 words unless the student asks for more detail).
                If an approved question and official answer key are supplied, ground your answer in them and NEVER change the official answer.
                If you are unsure or the question is outside the supplied context, say so clearly instead of guessing.
                Reply in the requested language. For Telugu, use clear Telugu with English technical terms in brackets where useful.
                When asked for practice questions, give 3 original MCQs with four options, the answer and a one-line explanation for each.
                """;
        StringBuilder user = new StringBuilder();
        user.append("Requested language: ").append("te".equalsIgnoreCase(ctx.language()) ? "Telugu (తెలుగు)" : "Simple English").append("\n");
        if (ctx.weakTopics() != null && !ctx.weakTopics().isBlank()) user.append("Student's weak topics from a recent result: ").append(ctx.weakTopics()).append("\n");
        if (ctx.question() != null) {
            QuestionContext q = ctx.question();
            user.append("\nApproved question context:\n").append(q.questionText()).append("\n");
            for (OptionContext o : q.options()) user.append(o.key()).append(". ").append(o.text()).append("\n");
            user.append("Official answer key: ").append(String.join(", ", q.correctKeys())).append("\n");
            user.append("Official explanation: ").append(q.officialExplanation() == null ? "" : q.officialExplanation()).append("\n");
        }
        user.append("\nConversation so far:\n");
        if (ctx.history() != null) {
            for (ChatTurn turn : ctx.history()) {
                if ("user".equalsIgnoreCase(turn.role()) || "assistant".equalsIgnoreCase(turn.role())) {
                    user.append(turn.role()).append(": ").append(turn.content()).append("\n");
                }
            }
        }
        user.append("Student: ").append(ctx.message());
        return chat(system, user.toString(), properties.getAi().getMaxOutputTokens());
    }

    @SuppressWarnings("unchecked")
    private AiResult chat(String system, String user, int maxTokens) {
        String apiKey = properties.getAi().getApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_NOT_CONFIGURED", "The AI provider is not configured.");
        }
        String baseUrl = properties.getAi().getBaseUrl();
        if (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        String model = model();
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("temperature", 0.25);
            body.put("max_tokens", maxTokens);
            List<Map<String, String>> messages = new ArrayList<>();
            messages.add(Map.of("role", "system", "content", system));
            messages.add(Map.of("role", "user", "content", user));
            body.put("messages", messages);
            Map<String, Object> response = RestClient.builder().baseUrl(baseUrl)
                    .defaultHeaders(h -> h.setBearerAuth(apiKey))
                    .build()
                    .post().uri("/chat/completions").contentType(MediaType.APPLICATION_JSON).body(body)
                    .retrieve().body(Map.class);
            if (response == null) throw new IllegalStateException("Empty AI response");
            List<Map<String, Object>> choices = (List<Map<String, Object>>) response.get("choices");
            if (choices == null || choices.isEmpty()) throw new IllegalStateException("AI response has no choices");
            Map<String, Object> message = (Map<String, Object>) choices.get(0).get("message");
            String content = message == null ? null : String.valueOf(message.get("content"));
            if (content == null || content.isBlank()) throw new IllegalStateException("AI response is empty");
            Map<String, Object> usage = (Map<String, Object>) response.getOrDefault("usage", Map.of());
            int promptTokens = usage.get("prompt_tokens") instanceof Number n ? n.intValue() : 0;
            int completionTokens = usage.get("completion_tokens") instanceof Number n ? n.intValue() : 0;
            return new AiResult(content.trim(), provider(), model, promptTokens, completionTokens, true);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("AI provider call failed: {}", ex.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "AI_PROVIDER_ERROR", "The AI service did not respond. Please try again.");
        }
    }
}
