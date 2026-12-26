package in.group2.exam.ai;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Offline study-guide provider. It does not call an external AI service and never claims to be AI-generated.
 * It builds a structured explanation from the approved question, official answer key and official explanation.
 */
@Component
public class LocalStudyProvider implements AiProvider {
    @Override
    public String provider() {
        return "local-study-guide";
    }

    @Override
    public boolean remote() {
        return false;
    }

    @Override
    public AiResult explain(QuestionContext ctx, String language) {
        boolean telugu = "te".equalsIgnoreCase(language);
        String correctKeys = String.join(", ", ctx.correctKeys());
        String correctText = ctx.options().stream().filter(o -> ctx.correctKeys().contains(o.key()))
                .map(OptionContext::text).collect(Collectors.joining("; "));
        StringBuilder sb = new StringBuilder();
        if (telugu) {
            sb.append("**సరైన సమాధానం: ").append(correctKeys).append(" — ").append(correctText).append("**\n\n");
            sb.append("**అధికారిక వివరణ**\n");
            sb.append(ctx.officialExplanation() == null || ctx.officialExplanation().isBlank()
                    ? "ఈ ప్రశ్నకు అధికారిక వివరణ ఇంకా జోడించబడలేదు. అధికారిక సమాధాన కీ ప్రకారం సరైన ఎంపిక " + correctKeys + "."
                    : ctx.officialExplanation()).append("\n\n");
            sb.append("**ఇతర ఎంపికలు ఎందుకు సరికావు**\n");
            for (OptionContext o : ctx.options()) {
                if (!ctx.correctKeys().contains(o.key())) {
                    sb.append("- ").append(o.key()).append(". ").append(o.text()).append(" — ఇది అధికారిక సమాధాన కీతో సరిపోలడం లేదు.\n");
                }
            }
            sb.append("\n**ముఖ్య అంశాలు**\n- సబ్జెక్ట్: ").append(ctx.subject()).append("\n- టాపిక్: ").append(ctx.topic()).append("\n- స్థాయి: ").append(ctx.difficulty()).append("\n\n");
            sb.append("**పరీక్షా చిట్కా**\nప్రశ్నలోని ముఖ్య పదాలను గుర్తించి, అధికారిక సమాధాన కీ ఆధారంగా ప్రతి ఎంపికను సరిపోల్చండి.\n\n");
            sb.append("_గమనిక: ఇది ఆఫ్‌లైన్ స్టడీ గైడ్. పూర్తి తెలుగు AI వివరణ కోసం నిర్వాహకులు AI_API_KEY ని సెట్ చేయాలి._");
        } else {
            sb.append("**Correct answer: ").append(correctKeys).append(" — ").append(correctText).append("**\n\n");
            sb.append("**Why this is correct**\n");
            sb.append(ctx.officialExplanation() == null || ctx.officialExplanation().isBlank()
                    ? "The official answer key marks option " + correctKeys + " as correct. Compare each option with the core definition, rule or fact tested by this question."
                    : ctx.officialExplanation()).append("\n\n");
            sb.append("**Why the other options are not correct**\n");
            for (OptionContext o : ctx.options()) {
                if (!ctx.correctKeys().contains(o.key())) {
                    sb.append("- **").append(o.key()).append(". ").append(o.text()).append("** — This option does not match the official answer key. Re-check the key fact or exception tested in the question.\n");
                }
            }
            sb.append("\n**Key concepts**\n- Subject: ").append(ctx.subject()).append("\n- Topic: ").append(ctx.topic()).append("\n- Difficulty: ").append(ctx.difficulty()).append("\n\n");
            sb.append("**Exam tip**\nUnderline the key words in the question stem and eliminate options that are factually wrong or only partly true.\n\n");
            sb.append("_Note: This is an offline study guide built from the approved answer key and official explanation. Connect an AI provider for a full AI explanation._");
        }
        return new AiResult(sb.toString(), provider(), "offline-template", 0, 0, false);
    }

    @Override
    public AiResult tutor(TutorContext ctx) {
        boolean telugu = "te".equalsIgnoreCase(ctx.language());
        StringBuilder sb = new StringBuilder();
        if (telugu) {
            sb.append("**ఆఫ్‌లైన్ స్టడీ గైడ్**\n\n");
            sb.append("పూర్తి AI ట్యూటర్ ఇప్పుడు అందుబాటులో లేదు. ");
            if (ctx.question() != null) {
                sb.append("ఈ ప్రశ్నకు అధికారిక సమాధానం **").append(String.join(", ", ctx.question().correctKeys())).append("**.\n\n");
                if (ctx.question().officialExplanation() != null && !ctx.question().officialExplanation().isBlank()) {
                    sb.append("**అధికారిక వివరణ:** ").append(ctx.question().officialExplanation()).append("\n\n");
                }
            }
            if (ctx.weakTopics() != null && !ctx.weakTopics().isBlank()) {
                sb.append("**బలహీన అంశాలు:** ").append(ctx.weakTopics()).append("\n\n");
            }
            sb.append("సలహా: బలహీన అంశాలను ముందుగా చదవండి, తర్వాత సంబంధిత మాక్ టెస్ట్‌లను మళ్లీ రాయండి. AI_API_KEY సెట్ చేసిన తర్వాత పూర్తి AI సహాయం అందుబాటులోకి వస్తుంది.");
        } else {
            sb.append("**Offline study guide**\n\n");
            sb.append("The full AI tutor is not connected in this environment. ");
            if (ctx.question() != null) {
                sb.append("For this question, the official answer key is **").append(String.join(", ", ctx.question().correctKeys())).append("**.\n\n");
                if (ctx.question().officialExplanation() != null && !ctx.question().officialExplanation().isBlank()) {
                    sb.append("**Official explanation:** ").append(ctx.question().officialExplanation()).append("\n\n");
                }
            }
            if (ctx.weakTopics() != null && !ctx.weakTopics().isBlank()) {
                sb.append("**Your weak topics from the selected result:** ").append(ctx.weakTopics()).append("\n\n");
            }
            sb.append("Suggested next step: revise the weak topics first, then retake the related mock tests. Set AI_API_KEY and choose an AI provider in Admin → Settings to enable the full AI tutor.");
        }
        return new AiResult(sb.toString(), provider(), "offline-template", 0, 0, false);
    }
}
