package in.group2.exam.catalog;

import in.group2.exam.common.ApiException;
import in.group2.exam.common.RateLimitService;
import in.group2.exam.admin.ContactMessage;
import in.group2.exam.admin.ContactMessageRepository;
import in.group2.exam.admin.StorageService;
import in.group2.exam.admin.UploadedFile;
import in.group2.exam.admin.UploadedFileRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static in.group2.exam.catalog.CatalogDtos.*;

@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicCatalogController {
    private final CatalogService catalogService;
    private final CourseRepository courseRepository;
    private final ContactMessageRepository contactMessageRepository;
    private final RateLimitService rateLimitService;
    private final UploadedFileRepository uploadedFileRepository;
    private final StorageService storageService;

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

    @GetMapping("/branding/logo/{id}")
    public ResponseEntity<byte[]> brandLogo(@PathVariable UUID id) {
        UploadedFile file = uploadedFileRepository.findById(id)
                .filter(f -> "BRANDING".equalsIgnoreCase(f.getPurpose()))
                .orElseThrow(() -> ApiException.notFound("FILE_NOT_FOUND", "Logo not found."));
        byte[] bytes = storageService.load(file);
        String type = file.getContentType() == null ? MediaType.IMAGE_PNG_VALUE : file.getContentType();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(type))
                .body(bytes);
    }

    @GetMapping("/questions/image/{id}")
    public ResponseEntity<byte[]> questionImage(@PathVariable UUID id) {
        UploadedFile file = uploadedFileRepository.findById(id)
                .filter(f -> "QUESTION_IMAGE".equalsIgnoreCase(f.getPurpose()))
                .orElseThrow(() -> ApiException.notFound("FILE_NOT_FOUND", "Image not found."));
        byte[] bytes = storageService.load(file);
        String type = file.getContentType() == null ? MediaType.IMAGE_PNG_VALUE : file.getContentType();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(type))
                .body(bytes);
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
