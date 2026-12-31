package in.group2.exam.admin;

import in.group2.exam.admin.AdminDtos.*;
import in.group2.exam.ai.AiDtos.*;
import in.group2.exam.ai.AiService;
import in.group2.exam.auth.UserPrincipal;
import in.group2.exam.catalog.*;
import in.group2.exam.common.Enums.QuestionStatus;
import in.group2.exam.payment.PaymentDtos.PurchaseView;
import in.group2.exam.support.SupportTicket;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {
    private final AdminService adminService;
    private final AdminContentService contentService;
    private final QuestionImportService importService;
    private final AiService aiService;
    private final UploadedFileRepository uploadedFileRepository;
    private final StorageService storageService;

    // ---------- dashboard ----------

    @GetMapping("/dashboard")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public AdminDashboard dashboard() {
        return adminService.dashboard();
    }

    // ---------- examinations ----------

    @GetMapping("/examinations")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public List<Examination> examinations() {
        return contentService.listExaminations();
    }

    @PostMapping("/examinations")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Examination createExamination(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody ExaminationRequest request) {
        return contentService.createExamination(actor, request);
    }

    @PutMapping("/examinations/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Examination updateExamination(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody ExaminationRequest request) {
        return contentService.updateExamination(actor, id, request);
    }

    @DeleteMapping("/examinations/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Map<String, String> archiveExamination(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveExamination(actor, id);
        return Map.of("message", "Examination archived.");
    }

    // ---------- courses ----------

    @GetMapping("/courses")
    @PreAuthorize("hasAnyAuthority('COURSE_MANAGE', 'PRICING_MANAGE')")
    public List<CatalogDtos.CourseCard> courses(@RequestParam(required = false) UUID examinationId) {
        return contentService.listCourses(examinationId);
    }

    @GetMapping("/courses/{id}/pricing-history")
    @PreAuthorize("hasAnyAuthority('COURSE_MANAGE', 'PRICING_MANAGE', 'AUDIT_VIEW')")
    public List<CoursePricingHistory> pricingHistory(@PathVariable UUID id) {
        return contentService.pricingHistory(id);
    }

    @PostMapping("/courses")
    @PreAuthorize("hasAnyAuthority('COURSE_MANAGE', 'PRICING_MANAGE')")
    public CatalogDtos.CourseCard createCourse(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody CourseRequest request) {
        return contentService.createCourse(actor, request);
    }

    @PutMapping("/courses/{id}")
    @PreAuthorize("hasAnyAuthority('COURSE_MANAGE', 'PRICING_MANAGE')")
    public CatalogDtos.CourseCard updateCourse(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody CourseRequest request) {
        return contentService.updateCourse(actor, id, request);
    }

    @DeleteMapping("/courses/{id}")
    @PreAuthorize("hasAuthority('COURSE_MANAGE')")
    public Map<String, String> archiveCourse(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveCourse(actor, id);
        return Map.of("message", "Course archived. Existing purchases and results are preserved.");
    }

    // ---------- subjects and topics ----------

    @GetMapping("/subjects")
    @PreAuthorize("hasAnyAuthority('EXAM_MANAGE', 'QUESTION_MANAGE', 'TEST_MANAGE')")
    public List<Subject> subjects(@RequestParam UUID courseId) {
        return contentService.listSubjects(courseId);
    }

    @PostMapping("/subjects")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Subject createSubject(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody SubjectRequest request) {
        return contentService.createSubject(actor, request);
    }

    @PutMapping("/subjects/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Subject updateSubject(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody SubjectRequest request) {
        return contentService.updateSubject(actor, id, request);
    }

    @DeleteMapping("/subjects/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Map<String, String> archiveSubject(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveSubject(actor, id);
        return Map.of("message", "Subject archived.");
    }

    @GetMapping("/topics")
    @PreAuthorize("hasAnyAuthority('EXAM_MANAGE', 'QUESTION_MANAGE', 'TEST_MANAGE')")
    public List<Topic> topics(@RequestParam UUID subjectId) {
        return contentService.listTopics(subjectId);
    }

    @PostMapping("/topics")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Topic createTopic(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody TopicRequest request) {
        return contentService.createTopic(actor, request);
    }

    @PutMapping("/topics/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Topic updateTopic(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody TopicRequest request) {
        return contentService.updateTopic(actor, id, request);
    }

    @DeleteMapping("/topics/{id}")
    @PreAuthorize("hasAuthority('EXAM_MANAGE')")
    public Map<String, String> archiveTopic(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveTopic(actor, id);
        return Map.of("message", "Topic archived.");
    }

    // ---------- test series and mock tests ----------

    @GetMapping("/test-series")
    @PreAuthorize("hasAnyAuthority('TEST_MANAGE', 'QUESTION_MANAGE')")
    public List<TestSeries> testSeries(@RequestParam UUID courseId) {
        return contentService.listTestSeries(courseId);
    }

    @PostMapping("/test-series")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public TestSeries createTestSeries(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody TestSeriesRequest request) {
        return contentService.createTestSeries(actor, request);
    }

    @PutMapping("/test-series/{id}")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public TestSeries updateTestSeries(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody TestSeriesRequest request) {
        return contentService.updateTestSeries(actor, id, request);
    }

    @DeleteMapping("/test-series/{id}")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public Map<String, String> archiveTestSeries(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveTestSeries(actor, id);
        return Map.of("message", "Test series archived.");
    }

    @GetMapping("/mock-tests")
    @PreAuthorize("hasAnyAuthority('TEST_MANAGE', 'QUESTION_MANAGE')")
    public List<CatalogDtos.TestCard> mockTests(@RequestParam(required = false) UUID courseId) {
        return contentService.listMockTests(courseId);
    }

    @PostMapping("/mock-tests")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public CatalogDtos.TestCard createMockTest(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody MockTestRequest request) {
        return contentService.createMockTest(actor, request);
    }

    @PutMapping("/mock-tests/{id}")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public CatalogDtos.TestCard updateMockTest(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody MockTestRequest request) {
        return contentService.updateMockTest(actor, id, request);
    }

    @DeleteMapping("/mock-tests/{id}")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public Map<String, String> archiveMockTest(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveMockTest(actor, id);
        return Map.of("message", "Mock test archived.");
    }

    @GetMapping("/mock-tests/{id}/questions")
    @PreAuthorize("hasAnyAuthority('TEST_MANAGE', 'QUESTION_MANAGE')")
    public Map<String, Object> assignedQuestions(@PathVariable UUID id) {
        return Map.of("questionIds", contentService.assignedQuestions(id));
    }

    @PutMapping("/mock-tests/{id}/questions")
    @PreAuthorize("hasAuthority('TEST_MANAGE')")
    public Map<String, Object> assignQuestions(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody AssignQuestionsRequest request) {
        return Map.of("questionIds", contentService.assignQuestions(actor, id, request));
    }

    // ---------- questions ----------

    @GetMapping("/questions")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'TEST_MANAGE')")
    public List<QuestionAdminView> questions(@RequestParam(required = false) UUID subjectId,
                                             @RequestParam(required = false) UUID courseId,
                                             @RequestParam(required = false) UUID topicId,
                                             @RequestParam(required = false) QuestionStatus status,
                                             @RequestParam(required = false) String language,
                                             @RequestParam(required = false) String q,
                                             @RequestParam(required = false) String difficulty,
                                             @RequestParam(required = false) UUID examinationId,
                                             @RequestParam(required = false) UUID mockTestId) {
        return contentService.listQuestions(subjectId, courseId, topicId, status, language, q, difficulty, examinationId, mockTestId);
    }

    @GetMapping("/questions/{id}/history")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'TEST_MANAGE')")
    public List<QuestionVersionView> questionHistory(@PathVariable UUID id) {
        return contentService.questionHistory(id);
    }

    @GetMapping("/questions/{id}")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'TEST_MANAGE')")
    public QuestionAdminView question(@PathVariable UUID id) {
        return contentService.getQuestion(id);
    }

    @PostMapping("/questions")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public QuestionAdminView createQuestion(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody QuestionRequest request) {
        return contentService.createQuestion(actor, request);
    }

    @PutMapping("/questions/{id}")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public QuestionAdminView updateQuestion(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody QuestionRequest request) {
        return contentService.updateQuestion(actor, id, request);
    }

    @DeleteMapping("/questions/{id}")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public Map<String, String> archiveQuestion(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        contentService.archiveQuestion(actor, id);
        return Map.of("message", "Question archived. Historical attempts keep their original snapshot.");
    }

    @PostMapping(value = "/questions/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public Map<String, Object> uploadQuestionImage(@AuthenticationPrincipal UserPrincipal actor,
                                                  @RequestPart("file") MultipartFile file) throws java.io.IOException {
        if (file == null || file.isEmpty()) throw in.group2.exam.common.ApiException.badRequest("EMPTY_FILE", "Choose an image to upload.");
        return adminService.uploadQuestionImage(actor, file.getOriginalFilename(), file.getContentType(), file.getBytes());
    }

    // ---------- imports and files ----------

    @GetMapping("/questions/import/template")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public ResponseEntity<byte[]> template() {
        byte[] bytes = importService.template();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"group2-question-upload-template.xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(bytes);
    }

    @GetMapping("/questions/import/template/json")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public ResponseEntity<byte[]> jsonTemplate() {
        byte[] bytes = importService.templateJson();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"group2-question-upload-template.json\"")
                .contentType(MediaType.APPLICATION_JSON)
                .body(bytes);
    }

    @PostMapping(value = "/questions/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public ImportBatchView preview(@AuthenticationPrincipal UserPrincipal actor,
                                   @RequestPart("file") MultipartFile file,
                                   @RequestParam UUID courseId,
                                   @RequestParam(required = false) UUID subjectId,
                                   @RequestParam(required = false) UUID topicId,
                                   @RequestParam(required = false) UUID mockTestId) {
        return importService.preview(actor, file, courseId, subjectId, topicId, mockTestId);
    }

    @GetMapping("/questions/import/batches")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public List<ImportBatchView> importHistory() {
        return importService.history();
    }

    @GetMapping("/questions/import/batches/{id}")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public ImportBatchView importBatch(@PathVariable UUID id) {
        return importService.get(id);
    }

    @PutMapping("/questions/import/batches/{id}/rows")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public ImportBatchView updateImportRows(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody ImportRowsUpdateRequest request) {
        return importService.updatePreview(actor, id, request.rows());
    }

    @PostMapping("/questions/import/batches/{id}/commit")
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public Map<String, Object> commitImport(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody ImportCommitRequest request) {
        return importService.commit(actor, id, request);
    }

    @PostMapping(value = "/question-papers/pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('QUESTION_MANAGE')")
    public PdfUploadResult uploadPdf(@AuthenticationPrincipal UserPrincipal actor, @RequestPart("file") MultipartFile file) {
        return importService.uploadPdf(actor, file);
    }

    @GetMapping("/files/{id}")
    @PreAuthorize("hasAnyAuthority('QUESTION_MANAGE', 'TEST_MANAGE', 'SUPPORT_MANAGE')")
    public ResponseEntity<byte[]> file(@PathVariable UUID id) {
        UploadedFile stored = uploadedFileRepository.findById(id).orElseThrow(() -> in.group2.exam.common.ApiException.notFound("FILE_NOT_FOUND", "File not found."));
        byte[] bytes = storageService.load(stored);
        String name = stored.getOriginalName().replaceAll("[\\r\\n\"\\\\]", "_");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + name + "\"")
                .contentType(MediaType.parseMediaType(stored.getContentType() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : stored.getContentType()))
                .body(bytes);
    }

    // ---------- coupons ----------

    @GetMapping("/coupons")
    @PreAuthorize("hasAuthority('PRICING_MANAGE')")
    public List<CouponView> coupons() {
        return adminService.listCoupons();
    }

    @PostMapping("/coupons")
    @PreAuthorize("hasAuthority('PRICING_MANAGE')")
    public CouponView createCoupon(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody CouponRequest request) {
        return adminService.createCoupon(actor, request);
    }

    @PutMapping("/coupons/{id}")
    @PreAuthorize("hasAuthority('PRICING_MANAGE')")
    public CouponView updateCoupon(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody CouponRequest request) {
        return adminService.updateCoupon(actor, id, request);
    }

    @DeleteMapping("/coupons/{id}")
    @PreAuthorize("hasAuthority('PRICING_MANAGE')")
    public CouponView disableCoupon(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        return adminService.disableCoupon(actor, id);
    }

    // ---------- users and entitlements ----------

    @GetMapping("/users")
    @PreAuthorize("hasAuthority('USER_MANAGE')")
    public Map<String, Object> users(@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return adminService.listUsers(q, page, size);
    }

    @GetMapping("/users/{id}")
    @PreAuthorize("hasAuthority('USER_MANAGE')")
    public AdminUserDetail userDetail(@PathVariable UUID id) {
        return adminService.userDetail(id);
    }

    @PutMapping("/users/{id}/status")
    @PreAuthorize("hasAuthority('USER_MANAGE')")
    public AdminUserView updateUserStatus(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody UserStatusRequest request) {
        return adminService.updateUserStatus(actor, id, request);
    }

    @PostMapping("/users/{id}/access")
    @PreAuthorize("hasAuthority('USER_MANAGE')")
    public EntitlementView grantAccess(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody GrantAccessRequest request) {
        return adminService.grantAccess(actor, id, request);
    }

    @DeleteMapping("/users/{id}/access/{courseId}")
    @PreAuthorize("hasAuthority('USER_MANAGE')")
    public Map<String, Object> revokeAccess(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @PathVariable UUID courseId,
                                            @RequestParam(required = false) String note) {
        return adminService.revokeAccess(actor, id, courseId, note);
    }

    // ---------- payments ----------

    @GetMapping("/payments")
    @PreAuthorize("hasAuthority('PAYMENT_MANAGE')")
    public List<PurchaseView> payments(@RequestParam(required = false) String status) {
        return adminService.listPayments(status);
    }

    @PostMapping("/payments/{id}/refund")
    @PreAuthorize("hasAuthority('PAYMENT_MANAGE')")
    public PurchaseView refund(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody RefundRequest request) {
        return adminService.refundPayment(actor, id, request.reason());
    }

    @GetMapping("/payments/export")
    @PreAuthorize("hasAuthority('PAYMENT_MANAGE')")
    public ResponseEntity<byte[]> exportPayments() {
        byte[] bytes = adminService.paymentsCsv().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"group2-payments.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(bytes);
    }

    // ---------- announcements ----------

    @GetMapping("/announcements")
    @PreAuthorize("hasAuthority('ANNOUNCEMENT_MANAGE')")
    public List<AnnouncementAdminView> announcements() {
        return adminService.listAnnouncements();
    }

    @PostMapping("/announcements")
    @PreAuthorize("hasAuthority('ANNOUNCEMENT_MANAGE')")
    public Map<String, Object> createAnnouncement(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody AnnouncementRequest request) {
        return adminService.createAnnouncement(actor, request);
    }

    @DeleteMapping("/announcements/{id}")
    @PreAuthorize("hasAuthority('ANNOUNCEMENT_MANAGE')")
    public AnnouncementAdminView deactivateAnnouncement(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id) {
        return adminService.deactivateAnnouncement(actor, id);
    }

    // ---------- AI review ----------

    @GetMapping("/explanations")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public List<ExplanationAdminView> explanations(@RequestParam(required = false) String status) {
        return aiService.adminList(status);
    }

    @PutMapping("/explanations/{id}")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public ExplanationAdminView updateExplanation(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody AdminExplanationUpdate request) {
        return aiService.adminUpdate(actor.getId(), id, request);
    }

    @PostMapping("/explanations/generate")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public ExplanationView generateExplanation(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody AdminGenerateRequest request) {
        return aiService.generateForAdmin(actor.getId(), request.questionId(), request.language());
    }

    @GetMapping("/explanations/reports")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public List<ReportView> explanationReports() {
        return aiService.adminReports();
    }

    public record ResolveReportRequest(String status, String note) {
    }

    @PutMapping("/explanations/reports/{id}")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public ReportView resolveReport(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @RequestBody ResolveReportRequest request) {
        return aiService.adminResolveReport(actor.getId(), id, request.status(), request.note());
    }

    @GetMapping("/ai/usage")
    @PreAuthorize("hasAuthority('AI_REVIEW')")
    public UsageSummary aiUsage() {
        return aiService.adminUsage();
    }

    // ---------- support ----------

    @GetMapping("/support/tickets")
    @PreAuthorize("hasAuthority('SUPPORT_MANAGE')")
    public List<SupportTicket> tickets() {
        return adminService.listTickets();
    }

    @PutMapping("/support/tickets/{id}")
    @PreAuthorize("hasAuthority('SUPPORT_MANAGE')")
    public SupportTicket replyTicket(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @Valid @RequestBody SupportReplyRequest request) {
        return adminService.replyTicket(actor, id, request);
    }

    @GetMapping("/contact-messages")
    @PreAuthorize("hasAuthority('SUPPORT_MANAGE')")
    public List<ContactMessage> contactMessages() {
        return adminService.listContactMessages();
    }

    @PutMapping("/contact-messages/{id}/status")
    @PreAuthorize("hasAuthority('SUPPORT_MANAGE')")
    public ContactMessage updateContactStatus(@AuthenticationPrincipal UserPrincipal actor, @PathVariable UUID id, @RequestParam String status) {
        return adminService.updateContactStatus(actor, id, status.toUpperCase());
    }

    // ---------- settings ----------

    @GetMapping("/settings")
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public List<PlatformSetting> settings() {
        return adminService.listSettings();
    }

    @PutMapping("/settings")
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public List<PlatformSetting> updateSettings(@AuthenticationPrincipal UserPrincipal actor, @Valid @RequestBody SettingsUpdateRequest request) {
        return adminService.updateSettings(actor, request.values());
    }

    @GetMapping("/storage")
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public Map<String, Object> storageStatus() {
        return storageService.status();
    }

    @PostMapping(value = "/settings/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public Map<String, Object> uploadLogo(@AuthenticationPrincipal UserPrincipal actor,
                                          @RequestPart("file") MultipartFile file,
                                          @RequestParam(defaultValue = "light") String mode) throws java.io.IOException {
        if (file == null || file.isEmpty()) throw in.group2.exam.common.ApiException.badRequest("EMPTY_FILE", "Choose a logo image to upload.");
        return adminService.uploadBrandLogo(actor, mode, file.getOriginalFilename(), file.getContentType(), file.getBytes());
    }

    // ---------- audit ----------

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAuthority('AUDIT_VIEW')")
    public Map<String, Object> auditLogs(@RequestParam(required = false) String entityType, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "30") int size) {
        return adminService.auditLogs(entityType, page, size);
    }
}
