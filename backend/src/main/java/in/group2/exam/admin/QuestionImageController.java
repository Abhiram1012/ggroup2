package in.group2.exam.admin;

import in.group2.exam.admin.AdminDtos.QuestionImageView;
import in.group2.exam.auth.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/question-images")
@RequiredArgsConstructor
public class QuestionImageController {
    private final QuestionImageService questionImageService;

    @GetMapping
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'TEST_MANAGE')")
    public List<QuestionImageView> list(@RequestParam(required = false) String q) {
        return questionImageService.list(q);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public QuestionImageView upload(@AuthenticationPrincipal UserPrincipal actor,
                                    @RequestPart("file") MultipartFile file,
                                    @RequestParam(required = false) String questionId) throws IOException {
        return questionImageService.upload(actor, file.getOriginalFilename(), file.getContentType(), file.getBytes(), baseUrl(), questionId);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public QuestionImageView replace(@AuthenticationPrincipal UserPrincipal actor,
                                     @PathVariable UUID id,
                                     @RequestPart("file") MultipartFile file,
                                     @RequestParam(required = false) String questionId) throws IOException {
        return questionImageService.replace(actor, id, file.getOriginalFilename(), file.getContentType(), file.getBytes(), baseUrl(), questionId);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public Map<String, String> delete(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        questionImageService.delete(actor, id);
        return Map.of("message", "Question image deleted.");
    }

    private String baseUrl() {
        return ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
    }
}
