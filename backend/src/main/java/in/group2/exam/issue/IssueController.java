package in.group2.exam.issue;

import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.issue.IssueDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/issues")
@RequiredArgsConstructor
public class IssueController {
    private final IssueService issueService;

    @PostMapping
    public IssueView report(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody ReportIssueRequest request) {
        return issueService.report(principal.getId(), request);
    }

    @GetMapping("/mine")
    public List<IssueView> mine(@AuthenticationPrincipal UserPrincipal principal) {
        return issueService.listMine(principal.getId());
    }

    @GetMapping("/{id}")
    public IssueView one(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID id) {
        return issueService.getMine(principal.getId(), id);
    }
}
