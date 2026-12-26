package in.group2.exam.catalog;

import in.group2.exam.common.ApiException;
import in.group2.exam.common.RateLimitService;
import in.group2.exam.admin.ContactMessage;
import in.group2.exam.admin.ContactMessageRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static in.group2.exam.catalog.CatalogDtos.*;

@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicCatalogController {
    private final CatalogService catalogService;
    private final CourseRepository courseRepository;
    private final ContactMessageRepository contactMessageRepository;
    private final RateLimitService rateLimitService;

    public record ContactRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 190) String email,
            @Size(max = 20) String phone,
            @Size(max = 180) String subject,
            @NotBlank @Size(max = 4000) String message
    ) {
    }

    @GetMapping("/settings")
    public Map<String, String> settings() {
        return catalogService.publicSettings();
    }

    @GetMapping("/overview")
    public OverviewResponse overview() {
        if ("true".equalsIgnoreCase(catalogService.setting("maintenance.enabled", "false"))) {
            // The public landing still loads so the maintenance message can be shown.
        }
        return catalogService.overview();
    }

    @GetMapping("/exams")
    public List<ExamView> exams() {
        return catalogService.overview().exams();
    }

    @GetMapping("/courses")
    public List<CourseCard> courses() {
        return catalogService.overview().courses();
    }

    @GetMapping("/courses/{slug}")
    public CourseDetail course(@PathVariable String slug) {
        Course course = courseRepository.findBySlugAndDeletedAtIsNull(slug)
                .filter(Course::isPublished)
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "That course was not found."));
        return catalogService.courseDetail(course, null, false);
    }

    @PostMapping("/contact")
    public ResponseEntity<Map<String, String>> contact(@Valid @RequestBody ContactRequest request, HttpServletRequest http) {
        String ip = http.getHeader("X-Forwarded-For") != null ? http.getHeader("X-Forwarded-For").split(",")[0].trim() : http.getRemoteAddr();
        rateLimitService.check("contact:" + ip, 5, Duration.ofHours(1), "Too many messages. Please try again later.");
        ContactMessage message = new ContactMessage();
        message.setName(request.name().trim());
        message.setEmail(request.email().trim().toLowerCase());
        message.setPhone(request.phone());
        message.setSubject(request.subject() == null || request.subject().isBlank() ? "General enquiry" : request.subject().trim());
        message.setMessage(request.message().trim());
        contactMessageRepository.save(message);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Thank you. Our team will reply to you by email soon."));
    }
}
