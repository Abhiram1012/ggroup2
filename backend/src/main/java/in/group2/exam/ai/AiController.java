package in.group2.exam.ai;

import in.group2.exam.ai.AiDtos.*;
import in.group2.exam.auth.UserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {
    private final AiService aiService;

    @GetMapping("/questions/{questionId}/explanation")
    public ExplanationView explanation(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID questionId,
                                       @RequestParam(defaultValue = "en") String language) {
        return aiService.explanationForStudent(principal.getId(), questionId, language);
    }

    @PostMapping("/tutor")
    public TutorResponse tutor(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody TutorRequest request) {
        return aiService.tutor(principal.getId(), request);
    }

    @PostMapping("/explanations/{explanationId}/report")
    public Map<String, String> report(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID explanationId,
                                      @Valid @RequestBody ReportRequest request) {
        return aiService.reportExplanation(principal.getId(), explanationId, request.reason());
    }
}
