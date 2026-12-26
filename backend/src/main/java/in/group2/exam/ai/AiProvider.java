package in.group2.exam.ai;

import java.util.List;

public interface AiProvider {
    String provider();

    boolean remote();

    AiResult explain(QuestionContext context, String language);

    AiResult tutor(TutorContext context);

    record OptionContext(String key, String text) {
    }

    record QuestionContext(
            String questionText, List<OptionContext> options, List<String> correctKeys, String officialExplanation,
            String subject, String topic, String difficulty, String sourceRef, String language
    ) {
    }

    record ChatTurn(String role, String content) {
    }

    record TutorContext(String message, List<ChatTurn> history, String language, String weakTopics, QuestionContext question) {
    }

    record AiResult(String content, String provider, String model, int promptTokens, int completionTokens, boolean aiGenerated) {
    }
}
