package in.group2.exam.student;

import in.group2.exam.analytics.LeaderboardService;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.student.StudentDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class StudentController {
    private final StudentService studentService;
    private final LeaderboardService leaderboardService;

    @GetMapping("/me/dashboard")
    public DashboardResponse dashboard(@AuthenticationPrincipal UserPrincipal principal) {
        return studentService.dashboard(principal.getId());
    }

    @GetMapping("/courses/mine")
    public List<MyCourseView> myCourses(@AuthenticationPrincipal UserPrincipal principal) {
        return studentService.myCourses(principal.getId());
    }

    @GetMapping("/courses/available")
    public List<AvailableCourseView> availableCourses(@AuthenticationPrincipal UserPrincipal principal) {
        return studentService.availableCourses(principal.getId());
    }

    @GetMapping("/courses/{slug}/learn")
    public CourseLearnView courseLearn(@AuthenticationPrincipal UserPrincipal principal, @PathVariable String slug) {
        return studentService.courseLearn(principal.getId(), slug);
    }

    @GetMapping("/me/course-access/{courseId}")
    public CourseAccessView courseAccess(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID courseId) {
        return studentService.accessView(principal.getId(), courseId);
    }

    @GetMapping("/bookmarks")
    public List<BookmarkView> bookmarks(@AuthenticationPrincipal UserPrincipal principal) {
        return studentService.listBookmarks(principal.getId());
    }

    @PostMapping("/bookmarks/{questionId}")
    public Map<String, Object> addBookmark(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID questionId) {
        return studentService.addBookmark(principal.getId(), questionId);
    }

    @DeleteMapping("/bookmarks/{questionId}")
    public Map<String, Object> removeBookmark(@AuthenticationPrincipal UserPrincipal principal, @PathVariable UUID questionId) {
        return studentService.removeBookmark(principal.getId(), questionId);
    }

    @GetMapping("/leaderboard")
    public LeaderboardResponse leaderboard(@AuthenticationPrincipal UserPrincipal principal,
                                           @RequestParam(defaultValue = "OVERALL") String scope,
                                           @RequestParam(required = false) UUID scopeId,
                                           @RequestParam(defaultValue = "ALL") String period,
                                           @RequestParam(defaultValue = "25") int limit) {
        return leaderboardService.leaderboard(principal.getId(), scope, scopeId, period, limit);
    }
}
