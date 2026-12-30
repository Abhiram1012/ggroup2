package in.group2.exam.issue;

import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.issue.IssueDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/issues")
@RequiredArgsConstructor
public class AdminIssueController {
    private final IssueService issueService;

    @GetMapping
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'SUPPORT_MANAGE', 'TEST_MANAGE')")
    public List<IssueView> list(@RequestParam(required = false) UUID courseId,
                                @RequestParam(required = false) UUID mockTestId,
                                @RequestParam(required = false) String mockTestNumber,
                                @RequestParam(required = false) String questionId,
                                @RequestParam(required = false) String status) {
        return issueService.adminList(courseId, mockTestId, mockTestNumber, questionId, status);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'SUPPORT_MANAGE', 'TEST_MANAGE')")
    public IssueView one(@PathVariable UUID id) {
        return issueService.adminGet(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'SUPPORT_MANAGE')")
    public IssueView update(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody UpdateIssueRequest request) {
        return issueService.adminUpdate(actor, id, request);
    }
}
