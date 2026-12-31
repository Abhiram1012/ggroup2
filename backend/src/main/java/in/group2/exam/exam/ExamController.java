package in.group2.exam.exam;

import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.exam.ExamDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ExamController {
    private final ExamService examService;

    @PostMapping("/tests/{testId}/start")
    public AttemptState start(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID testId) {
        return examService.startAttempt(principal.getId(), testId);
    }

    @PostMapping("/tests/{testId}/restart")
    public AttemptState restart(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID testId) {
        return examService.restartAttempt(principal.getId(), testId);
    }

    @GetMapping("/attempts/{attemptId}")
    public AttemptState state(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId) {
        return examService.getAttempt(principal.getId(), attemptId);
    }

    @PutMapping("/attempts/{attemptId}/answers/{questionId}")
    public AnswerSaveResponse saveAnswer(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId,
                                         @PathVariable UUID questionId, @Valid @RequestBody AnswerSaveRequest request) {
        return examService.saveAnswer(principal.getId(), attemptId, questionId, request);
    }

    @PostMapping("/attempts/{attemptId}/heartbeat")
    public AnswerSaveResponse heartbeat(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId,
                                        @Valid @RequestBody HeartbeatRequest request) {
        return examService.heartbeat(principal.getId(), attemptId, request);
    }

    @PostMapping("/attempts/{attemptId}/resume")
    public ResumeResponse resume(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId,
                                 @RequestBody ResumeRequest request) {
        return examService.resume(principal.getId(), attemptId, request);
    }

    @PostMapping("/attempts/{attemptId}/submit")
    public SubmitResponse submit(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId) {
        return examService.submit(principal.getId(), attemptId);
    }

    @GetMapping("/attempts/{attemptId}/result")
    public ResultView result(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID attemptId) {
        return examService.getResult(principal.getId(), attemptId);
    }

    @GetMapping("/results/mine")
    public List<ResultSummary> myResults(@AuthenticationPrincipal UserPrincipal principal) {
        return examService.listMyResults(principal.getId());
    }
}
