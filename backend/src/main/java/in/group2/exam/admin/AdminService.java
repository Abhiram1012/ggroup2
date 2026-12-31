package in.group2.exam.admin;

import in.group2.exam.access.AccessService;
import in.group2.exam.access.CourseEntitlement;
import in.group2.exam.access.CourseEntitlementRepository;
import in.group2.exam.admin.AdminDtos.*;
import in.group2.exam.ai.AiExplanationReportRepository;
import in.group2.exam.auth.*;
import in.group2.exam.catalog.*;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.*;
import in.group2.exam.config.AppProperties;
import in.group2.exam.exam.ExamService;
import in.group2.exam.exam.TestResultRepository;
import in.group2.exam.notification.Announcement;
import in.group2.exam.notification.AnnouncementRepository;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.payment.*;
import in.group2.exam.payment.PaymentDtos.PurchaseView;
import in.group2.exam.question.QuestionExplanationRepository;
import in.group2.exam.question.QuestionRepository;
import in.group2.exam.support.SupportTicket;
import in.group2.exam.support.SupportTicketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Service
@RequiredArgsConstructor
public class AdminService {
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final ExaminationRepository examinationRepository;
    private final CourseRepository courseRepository;
    private final MockTestRepository mockTestRepository;
    private final QuestionRepository questionRepository;
    private final PurchaseRepository purchaseRepository;
    private final CouponRepository couponRepository;
    private final CourseEntitlementRepository entitlementRepository;
    private final PlatformSettingRepository settingRepository;
    private final AnnouncementRepository announcementRepository;
    private final ContactMessageRepository contactMessageRepository;
    private final SupportTicketRepository ticketRepository;
    private final AdminAuditLogRepository auditLogRepository;
    private final AiExplanationReportRepository explanationReportRepository;
    private final QuestionExplanationRepository explanationRepository;
    private final TestResultRepository resultRepository;
    private final AccessService accessService;
    private final PaymentService paymentService;
    private final ExamService examService;
    private final NotificationService notificationService;
    private final CatalogService catalogService;
    private final AuditService auditService;
    private final StorageService storageService;
    private final AppProperties properties;
    private final JdbcTemplate jdbc;

    private static Map<String, Object> details(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) map.put(String.valueOf(pairs[i]), pairs[i + 1]);
        return map;
    }

    private long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0L : value;
    }

    private BigDecimal sum(String sql, Object... args) {
        BigDecimal value = jdbc.queryForObject(sql, BigDecimal.class, args);
        return value == null ? BigDecimal.ZERO : value;
    }

    private static Instant monthStart() {
        return LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    // ---------- dashboard ----------

    public AdminDashboard dashboard() {
        Instant monthStart = monthStart();
        long totalUsers = count("select count(*) from users where deleted_at is null");
        long activeUsers = count("select count(*) from users where deleted_at is null and enabled = true");
        long paidUsers = count("select count(distinct user_id) from purchases where status = 'PAID'");
        long newUsers = count("select count(*) from users where deleted_at is null and created_at >= ?", java.sql.Timestamp.from(monthStart));
        long paidPurchases = count("select count(*) from purchases where status = 'PAID'");
        long allPurchases = count("select count(*) from purchases where status <> 'CANCELLED'");
        BigDecimal totalRevenue = sum("select coalesce(sum(final_amount), 0) from purchases where status = 'PAID'");
        BigDecimal monthRevenue = sum("select coalesce(sum(final_amount), 0) from purchases where status = 'PAID' and paid_at >= ?", java.sql.Timestamp.from(monthStart));
        long exams = count("select count(*) from examinations where deleted_at is null");
        long courses = count("select count(*) from courses where deleted_at is null");
        long tests = mockTestRepository.countActive();
        long publishedTests = mockTestRepository.countPublished();
        long questions = questionRepository.countActive();
        long approved = questionRepository.countByStatusActive(QuestionStatus.APPROVED);
        long testsTaken = resultRepository.count();
        long testsThisMonth = resultRepository.countSince(monthStart);
        long aiExplanations = explanationRepository.countByAiGeneratedTrue();
        long openTickets = count("select count(*) from support_tickets where status in ('OPEN', 'IN_PROGRESS')");
        long openReports = explanationReportRepository.countByStatus("OPEN");

        List<PurchaseView> recent = purchaseRepository.findAllByOrderByCreatedAtDesc().stream().limit(8).map(paymentService::toView).toList();
        List<Map<String, Object>> revenueByMonth = jdbc.queryForList("""
                select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, coalesce(sum(final_amount), 0) as revenue, count(*) as purchases
                from purchases where status = 'PAID' and paid_at >= ?
                group by 1 order by 1 asc
                """, java.sql.Timestamp.from(LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1).minusMonths(5).atStartOfDay(ZoneOffset.UTC).toInstant()));
        List<Map<String, Object>> salesByCourse = jdbc.queryForList("""
                select c.id as "courseId", c.name as "courseName", count(p.id) as purchases, coalesce(sum(p.final_amount), 0) as revenue
                from purchases p join courses c on c.id = p.course_id
                where p.status = 'PAID'
                group by c.id, c.name order by revenue desc limit 10
                """);
        List<AdminAuditLog> recentAudit = auditLogRepository.findAll(PageRequest.of(0, 8, Sort.by(Sort.Direction.DESC, "createdAt"))).getContent();
        return new AdminDashboard(totalUsers, activeUsers, paidUsers, newUsers, allPurchases, paidPurchases, totalRevenue, monthRevenue,
                exams, courses, tests, publishedTests, questions, approved, testsTaken, testsThisMonth, aiExplanations, openTickets, openReports,
                recent, revenueByMonth, salesByCourse, recentAudit);
    }

    // ---------- coupons ----------

    private CouponView couponView(Coupon c) {
        String courseName = c.getCourseId() == null ? null : courseRepository.findById(c.getCourseId()).map(Course::getName).orElse("(removed)");
        int remaining = c.getMaxUses() == 0 ? -1 : Math.max(0, c.getMaxUses() - c.getUsedCount());
        return new CouponView(c.getId(), c.getCode(), c.getDescription(), c.getDiscountType().name(), c.getDiscountValue(), c.getMaxDiscount(),
                c.getCourseId(), courseName, c.getMaxUses(), c.getUsedCount(), remaining, c.getPerUserLimit(), c.getValidFrom(), c.getValidUntil(), c.isActive(), c.getCreatedAt());
    }

    public List<CouponView> listCoupons() {
        return couponRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream().map(this::couponView).toList();
    }

    private void validateCoupon(CouponRequest req, UUID excludeId) {
        if (req.discountType() == DiscountType.PERCENT && req.discountValue().compareTo(new BigDecimal("100")) > 0) {
            throw ApiException.badRequest("INVALID_DISCOUNT", "A percentage discount cannot be more than 100%.");
        }
        if (req.validUntil() != null && req.validUntil().isBefore(req.validFrom() == null ? Instant.now() : req.validFrom())) {
            throw ApiException.badRequest("INVALID_WINDOW", "Coupon expiry must be after its start.");
        }
        if (req.courseId() != null) courseRepository.findByIdAndDeletedAtIsNull(req.courseId()).orElseThrow(() -> ApiException.badRequest("COURSE_NOT_FOUND", "Selected course was not found."));
        couponRepository.findByCodeIgnoreCase(req.code().trim()).filter(c -> !c.getId().equals(excludeId))
                .ifPresent(c -> { throw ApiException.conflict("COUPON_CODE_IN_USE", "A coupon with this code already exists."); });
    }

    @Transactional
    public CouponView createCoupon(UserPrincipal actor, CouponRequest req) {
        validateCoupon(req, null);
        Coupon c = new Coupon();
        applyCoupon(c, req);
        c.setCode(req.code().trim().toUpperCase());
        c.setUsedCount(0);
        c.setCreatedBy(actor.getId());
        c.setCreatedAt(Instant.now());
        couponRepository.save(c);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE", "COUPON", c.getId().toString(), details("code", c.getCode(), "type", c.getDiscountType().name(), "value", c.getDiscountValue(), "courseId", c.getCourseId()));
        return couponView(c);
    }

    private void applyCoupon(Coupon c, CouponRequest req) {
        c.setDescription(req.description());
        c.setDiscountType(req.discountType());
        c.setDiscountValue(req.discountValue());
        c.setMaxDiscount(req.maxDiscount());
        c.setCourseId(req.courseId());
        c.setMaxUses(req.maxUses() == null ? 100 : req.maxUses());
        c.setPerUserLimit(req.perUserLimit());
        c.setValidFrom(req.validFrom() == null ? Instant.now() : req.validFrom());
        c.setValidUntil(req.validUntil());
        c.setActive(req.active());
    }

    @Transactional
    public CouponView updateCoupon(UserPrincipal actor, UUID id, CouponRequest req) {
        Coupon c = couponRepository.findById(id).orElseThrow(() -> ApiException.notFound("COUPON_NOT_FOUND", "Coupon not found."));
        validateCoupon(req, id);
        applyCoupon(c, req);
        c.setCode(req.code().trim().toUpperCase());
        couponRepository.save(c);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE", "COUPON", id.toString(), details("code", c.getCode(), "value", c.getDiscountValue(), "active", c.isActive(), "maxUses", c.getMaxUses()));
        return couponView(c);
    }

    @Transactional
    public CouponView disableCoupon(UserPrincipal actor, UUID id) {
        Coupon c = couponRepository.findById(id).orElseThrow(() -> ApiException.notFound("COUPON_NOT_FOUND", "Coupon not found."));
        c.setActive(false);
        couponRepository.save(c);
        auditService.log(actor.getId(), actor.getEmail(), "DISABLE", "COUPON", id.toString(), details("code", c.getCode()));
        return couponView(c);
    }

    // ---------- users and access ----------

    private AdminUserView adminUserView(User u) {
        boolean locked = u.getLockedUntil() != null && u.getLockedUntil().isAfter(Instant.now());
        long purchases = count("select count(*) from purchases where user_id = ? and status = 'PAID'", u.getId());
        long entitlements = count("select count(*) from course_entitlements where user_id = ? and active = true", u.getId());
        return new AdminUserView(AuthDtos.UserView.from(u), locked, u.getLockedUntil(), u.getLastLoginAt(), purchases, entitlements);
    }

    public Map<String, Object> listUsers(String q, int page, int size) {
        int safeSize = Math.max(1, Math.min(size, 100));
        Page<User> users = userRepository.search(q == null || q.isBlank() ? "" : q.trim().toLowerCase(), PageRequest.of(Math.max(0, page), safeSize, Sort.by(Sort.Direction.DESC, "createdAt")));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("content", users.getContent().stream().map(this::adminUserView).toList());
        result.put("page", users.getNumber());
        result.put("size", users.getSize());
        result.put("totalElements", users.getTotalElements());
        result.put("totalPages", users.getTotalPages());
        return result;
    }

    public EntitlementView entitlementView(CourseEntitlement e) {
        String courseName = courseRepository.findById(e.getCourseId()).map(Course::getName).orElse("(removed)");
        boolean usable = e.isUsableAt(Instant.now());
        return new EntitlementView(e.getId(), e.getUserId(), e.getCourseId(), courseName, e.getSource().name(), e.getStartsAt(), e.getExpiresAt(),
                e.isActive(), e.getRevokedAt(), e.getNotes(), usable);
    }

    public AdminUserDetail userDetail(UUID userId) {
        User user = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        List<EntitlementView> entitlements = entitlementRepository.findByUserIdOrderByCreatedAtDesc(userId).stream().map(this::entitlementView).toList();
        return new AdminUserDetail(adminUserView(user), entitlements, paymentService.listMine(userId), examService.listMyResults(userId));
    }

    @Transactional
    public AdminUserView updateUserStatus(UserPrincipal actor, UUID userId, UserStatusRequest req) {
        User target = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        if (target.hasRole("SUPER_ADMIN") && !actor.hasRole("SUPER_ADMIN")) {
            throw ApiException.forbidden("PROTECTED_ACCOUNT", "Only a super admin can change another super admin account.");
        }
        if (target.getId().equals(actor.getId()) && !req.enabled()) {
            throw ApiException.badRequest("CANNOT_DISABLE_SELF", "You cannot disable your own account.");
        }
        boolean wasEnabled = target.isEnabled();
        target.setEnabled(req.enabled());
        if (req.accountNonLocked() != null) target.setAccountNonLocked(req.accountNonLocked());
        if (Boolean.TRUE.equals(req.unlock()) || Boolean.TRUE.equals(req.accountNonLocked())) {
            target.setLockedUntil(null);
            target.setFailedLoginAttempts(0);
            target.setAccountNonLocked(true);
        }
        if (!req.enabled()) {
            target.setTokenVersion(target.getTokenVersion() + 1);
            refreshTokenRepository.revokeAllForUser(userId, Instant.now());
        }
        target.setUpdatedAt(Instant.now());
        userRepository.save(target);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE_STATUS", "USER", userId.toString(),
                details("email", target.getEmail(), "wasEnabled", wasEnabled, "enabled", target.isEnabled(), "unlocked", Boolean.TRUE.equals(req.unlock())));
        if (wasEnabled && !target.isEnabled()) {
            notificationService.createAndEmail(userId, "Your account was disabled", "Your Group2 account has been disabled by an administrator. Contact support if you think this is a mistake.", "ACCOUNT", "/app/support", true);
        }
        return adminUserView(target);
    }

    @Transactional
    public EntitlementView grantAccess(UserPrincipal actor, UUID userId, GrantAccessRequest req) {
        User target = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        Course course = courseRepository.findByIdAndDeletedAtIsNull(req.courseId()).orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "Course not found."));
        CourseEntitlement e = accessService.grantByAdmin(userId, course, req.expiresAt(), req.lifetime(), req.notes(), actor.getId(),
                req.complimentary() ? EntitlementSource.COMPLIMENTARY : EntitlementSource.ADMIN);
        auditService.log(actor.getId(), actor.getEmail(), "GRANT_ACCESS", "COURSE_ENTITLEMENT", e.getId().toString(),
                details("userId", userId, "email", target.getEmail(), "courseId", course.getId(), "course", course.getName(), "lifetime", e.getExpiresAt() == null, "expiresAt", e.getExpiresAt(), "source", e.getSource().name(), "notes", req.notes()));
        String expiry = e.getExpiresAt() == null ? "lifetime access" : "access until " + e.getExpiresAt();
        notificationService.createAndEmail(userId, "Course access granted — " + course.getName(), course.getName() + " has been unlocked for you (" + expiry + "). Start practising from My Courses.", "ACCESS", "/app/courses/" + course.getSlug(), true);
        return entitlementView(e);
    }

    @Transactional
    public Map<String, Object> revokeAccess(UserPrincipal actor, UUID userId, UUID courseId, String note) {
        User target = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        Course course = courseRepository.findById(courseId).orElse(null);
        CourseEntitlement e = accessService.revoke(userId, courseId, actor.getId(), note);
        auditService.log(actor.getId(), actor.getEmail(), "REVOKE_ACCESS", "COURSE_ENTITLEMENT", e.getId().toString(),
                details("userId", userId, "email", target.getEmail(), "courseId", courseId, "course", course == null ? null : course.getName(), "note", note));
        notificationService.createAndEmail(userId, "Course access removed", "Your access to " + (course == null ? "a course" : course.getName()) + " was removed by an administrator. Contact support if you have questions.", "ACCESS", "/app/support", true);
        return Map.of("message", "Access revoked.", "entitlement", entitlementView(e));
    }

    // ---------- payments ----------

    public List<PurchaseView> listPayments(String status) {
        List<Purchase> purchases = purchaseRepository.findAllByOrderByCreatedAtDesc();
        return purchases.stream()
                .filter(p -> status == null || status.isBlank() || p.getStatus().name().equalsIgnoreCase(status))
                .map(paymentService::toView).toList();
    }

    @Transactional
    public PurchaseView refundPayment(UserPrincipal actor, UUID purchaseId, String reason) {
        PurchaseView view = paymentService.refund(purchaseId, actor.getId(), reason);
        auditService.log(actor.getId(), actor.getEmail(), "REFUND", "PURCHASE", purchaseId.toString(), details("amount", view.finalAmount(), "currency", view.currency(), "email", view.studentEmail(), "course", view.courseTitle(), "reason", reason));
        return view;
    }

    public String paymentsCsv() {
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("Purchase ID,Created At,Paid At,Student,Email,Course,Status,Provider,Order ID,Payment ID,Base Amount,Discount,Final Amount,Currency,Coupon\n");
        for (PurchaseView p : listPayments(null)) {
            sb.append(csv(p.id().toString())).append(',').append(csv(p.createdAt() == null ? "" : p.createdAt().toString())).append(',')
                    .append(csv(p.paidAt() == null ? "" : p.paidAt().toString())).append(',').append(csv(p.studentName())).append(',')
                    .append(csv(p.studentEmail())).append(',').append(csv(p.courseTitle())).append(',').append(csv(p.status())).append(',')
                    .append(csv(p.provider())).append(',').append(csv(p.providerOrderId())).append(',').append(csv(p.providerPaymentId())).append(',')
                    .append(p.baseAmount()).append(',').append(p.discountAmount()).append(',').append(p.finalAmount()).append(',')
                    .append(csv(p.currency())).append(',').append(csv(p.couponCode())).append('\n');
        }
        return sb.toString();
    }

    private static String csv(String value) {
        if (value == null) return "";
        String v = value.replace("\"", "\"\"");
        return "\"" + v + "\"";
    }

    // ---------- announcements ----------

    public List<AnnouncementAdminView> listAnnouncements() {
        Map<UUID, String> courseNames = new HashMap<>();
        return announcementRepository.findAllByOrderByCreatedAtDesc().stream().map(a -> {
            String courseName = a.getCourseId() == null ? null : courseNames.computeIfAbsent(a.getCourseId(), id -> courseRepository.findById(id).map(Course::getName).orElse("(removed)"));
            return new AnnouncementAdminView(a.getId(), a.getTitle(), a.getBody(), a.getAudienceType().name(), a.getCourseId(), courseName, a.getUserIds(), a.isActive(), a.getPublishedAt(), a.getCreatedAt());
        }).toList();
    }

    @Transactional
    public Map<String, Object> createAnnouncement(UserPrincipal actor, AnnouncementRequest req) {
        if (req.audienceType() == AudienceType.COURSE) {
            if (req.courseId() == null) throw ApiException.badRequest("COURSE_REQUIRED", "Choose the course that should receive this announcement.");
            courseRepository.findByIdAndDeletedAtIsNull(req.courseId()).orElseThrow(() -> ApiException.badRequest("COURSE_NOT_FOUND", "Selected course was not found."));
        }
        if (req.audienceType() == AudienceType.USERS && (req.userIds() == null || req.userIds().isEmpty())) {
            throw ApiException.badRequest("USERS_REQUIRED", "Choose at least one student.");
        }
        Announcement a = new Announcement();
        a.setTitle(req.title().trim());
        a.setBody(req.body().trim());
        a.setAudienceType(req.audienceType());
        a.setCourseId(req.audienceType() == AudienceType.COURSE ? req.courseId() : null);
        a.setUserIds(req.audienceType() == AudienceType.USERS ? req.userIds().stream().distinct().toList() : null);
        a.setActive(true);
        a.setCreatedBy(actor.getId());
        a.setCreatedAt(Instant.now());
        announcementRepository.save(a);
        int recipients = 0;
        if (req.publishNow()) recipients = notificationService.publishAnnouncement(a);
        auditService.log(actor.getId(), actor.getEmail(), "CREATE_ANNOUNCEMENT", "ANNOUNCEMENT", a.getId().toString(),
                details("title", a.getTitle(), "audience", a.getAudienceType().name(), "courseId", a.getCourseId(), "published", req.publishNow(), "recipients", recipients));
        AnnouncementAdminView view = listAnnouncements().stream().filter(v -> v.id().equals(a.getId())).findFirst().orElse(null);
        return details("announcement", view, "recipients", recipients);
    }

    @Transactional
    public AnnouncementAdminView deactivateAnnouncement(UserPrincipal actor, UUID id) {
        Announcement a = announcementRepository.findById(id).orElseThrow(() -> ApiException.notFound("ANNOUNCEMENT_NOT_FOUND", "Announcement not found."));
        a.setActive(false);
        announcementRepository.save(a);
        auditService.log(actor.getId(), actor.getEmail(), "DEACTIVATE_ANNOUNCEMENT", "ANNOUNCEMENT", id.toString(), details("title", a.getTitle()));
        return listAnnouncements().stream().filter(v -> v.id().equals(id)).findFirst().orElseThrow();
    }

    // ---------- settings ----------

    public List<PlatformSetting> listSettings() {
        return settingRepository.findAllByOrderByCategoryAscKeyAsc();
    }

    private void validateSetting(String key, String value) {
        if (value == null) throw ApiException.badRequest("INVALID_SETTING", key + " cannot be empty.");
        if (value.length() > 3000) throw ApiException.badRequest("INVALID_SETTING", key + " is too long.");
        String v = value.trim();
        switch (key) {
            case "pricing.defaultPrice" -> {
                try {
                    if (new BigDecimal(v).compareTo(BigDecimal.ZERO) < 0) throw new NumberFormatException();
                } catch (NumberFormatException ex) {
                    throw ApiException.badRequest("INVALID_SETTING", "Default price must be a non-negative number.");
                }
            }
            case "pricing.defaultAccessDays" -> {
                try {
                    int days = Integer.parseInt(v);
                    if (days < 1 || days > 3650) throw new NumberFormatException();
                } catch (NumberFormatException ex) {
                    throw ApiException.badRequest("INVALID_SETTING", "Default access days must be between 1 and 3650.");
                }
            }
            case "payments.provider" -> {
                if (!List.of("dev", "razorpay").contains(v.toLowerCase())) throw ApiException.badRequest("INVALID_SETTING", "Payment provider must be dev or razorpay.");
                if ("razorpay".equals(v.toLowerCase()) && (!properties.isDevMode() && (properties.getRazorpay().getKeyId().isBlank() || properties.getRazorpay().getKeySecret().isBlank()))) {
                    throw ApiException.badRequest("INVALID_SETTING", "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in the server environment before enabling Razorpay.");
                }
            }
            case "ai.provider" -> {
                if (!List.of("auto", "local", "openai").contains(v.toLowerCase())) throw ApiException.badRequest("INVALID_SETTING", "AI provider must be auto, local or openai.");
            }
            case "ai.monthlyRequestLimit" -> {
                try {
                    int limit = Integer.parseInt(v);
                    if (limit < 0 || limit > 1_000_000) throw new NumberFormatException();
                } catch (NumberFormatException ex) {
                    throw ApiException.badRequest("INVALID_SETTING", "Monthly AI limit must be a non-negative whole number.");
                }
            }
            case "maintenance.enabled", "leaderboard.enabled", "ai.tutorEnabled", "pricing.allowSeparatePurchase" -> {
                if (!List.of("true", "false").contains(v.toLowerCase())) throw ApiException.badRequest("INVALID_SETTING", key + " must be true or false.");
            }
            case "brand.name" -> {
                if (v.isBlank()) throw ApiException.badRequest("INVALID_SETTING", "Brand name cannot be blank.");
            }
            default -> {
                if (key.startsWith("brand.hero") && v.isBlank()) throw ApiException.badRequest("INVALID_SETTING", key + " cannot be blank.");
            }
        }
    }

    @Transactional
    public List<PlatformSetting> updateSettings(UserPrincipal actor, Map<String, String> values) {
        if (values == null || values.isEmpty()) throw ApiException.badRequest("NO_SETTINGS", "No settings were provided.");
        List<String> changed = new ArrayList<>();
        for (Map.Entry<String, String> entry : values.entrySet()) {
            PlatformSetting setting = settingRepository.findById(entry.getKey()).orElseThrow(() -> ApiException.badRequest("UNKNOWN_SETTING", "Unknown setting: " + entry.getKey()));
            if (!"maintenance.message".equals(entry.getKey()) && !entry.getKey().startsWith("brand.") && !"email.from".equals(entry.getKey()) && !"sms.senderId".equals(entry.getKey())) {
                validateSetting(entry.getKey(), entry.getValue());
            }
            String value = entry.getValue() == null ? "" : entry.getValue().trim();
            if (List.of("maintenance.enabled", "leaderboard.enabled", "ai.tutorEnabled", "pricing.allowSeparatePurchase").contains(entry.getKey())) value = value.toLowerCase();
            if (!value.equals(setting.getValue())) {
                setting.setValue(value);
                setting.setUpdatedBy(actor.getId());
                setting.setUpdatedAt(Instant.now());
                settingRepository.save(setting);
                changed.add(entry.getKey());
            }
        }
        if (!changed.isEmpty()) auditService.log(actor.getId(), actor.getEmail(), "UPDATE_SETTINGS", "PLATFORM_SETTING", null, details("changedKeys", changed));
        return listSettings();
    }

    @Transactional
    public Map<String, Object> uploadQuestionImage(UserPrincipal actor, String originalName, String contentType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("EMPTY_FILE", "Choose an image to upload.");
        if (bytes.length > 5 * 1024 * 1024) throw ApiException.badRequest("IMAGE_TOO_LARGE", "Question image must be 5 MB or smaller.");
        String type = contentType == null ? "" : contentType.trim().toLowerCase();
        if (!List.of("image/png", "image/jpeg", "image/webp", "image/gif").contains(type)) {
            throw ApiException.badRequest("INVALID_IMAGE_TYPE", "Upload a PNG, JPG, WEBP or GIF image.");
        }
        String safeName = originalName == null || originalName.isBlank() ? "question-image" : originalName;
        UploadedFile stored = storageService.store(actor.getId(), "QUESTION_IMAGE", safeName, type, bytes);
        String url = "/api/public/questions/image/" + stored.getId();
        auditService.log(actor.getId(), actor.getEmail(), "UPLOAD_QUESTION_IMAGE", "QUESTION", null,
                details("url", url, "sizeBytes", bytes.length, "provider", stored.getStorageProvider()));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("url", url);
        result.put("provider", stored.getStorageProvider());
        return result;
    }

    @Transactional
    public Map<String, Object> uploadBrandLogo(UserPrincipal actor, String mode, String originalName, String contentType, byte[] bytes) {
        String normalizedMode = mode == null ? "light" : mode.trim().toLowerCase();
        if (!List.of("light", "dark").contains(normalizedMode)) {
            throw ApiException.badRequest("INVALID_LOGO_MODE", "Logo mode must be light or dark.");
        }
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("EMPTY_FILE", "Choose a logo image to upload.");
        if (bytes.length > 2 * 1024 * 1024) throw ApiException.badRequest("LOGO_TOO_LARGE", "Logo image must be 2 MB or smaller.");
        String type = contentType == null ? "" : contentType.trim().toLowerCase();
        if (!List.of("image/png", "image/jpeg", "image/webp").contains(type)) {
            throw ApiException.badRequest("INVALID_LOGO_TYPE", "Upload a PNG, JPG or WEBP image.");
        }
        String key = "dark".equals(normalizedMode) ? "brand.logoDarkUrl" : "brand.logoUrl";
        PlatformSetting setting = settingRepository.findById(key)
                .orElseThrow(() -> ApiException.badRequest("UNKNOWN_SETTING", "Unknown setting: " + key));
        String safeName = originalName == null || originalName.isBlank() ? "logo" : originalName;
        UploadedFile stored = storageService.store(actor.getId(), "BRANDING", safeName, type, bytes);
        String url = "/api/public/branding/logo/" + stored.getId();
        setting.setValue(url);
        setting.setUpdatedBy(actor.getId());
        setting.setUpdatedAt(Instant.now());
        settingRepository.save(setting);
        auditService.log(actor.getId(), actor.getEmail(), "UPLOAD_LOGO", "PLATFORM_SETTING", key,
                details("mode", normalizedMode, "url", url, "sizeBytes", bytes.length, "provider", stored.getStorageProvider()));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("key", key);
        result.put("url", url);
        result.put("provider", stored.getStorageProvider());
        return result;
    }

    // ---------- support and contact ----------

    public List<SupportTicket> listTickets() {
        return ticketRepository.findAllByOrderByCreatedAtDesc();
    }

    public List<ContactMessage> listContactMessages() {
        return contactMessageRepository.findTop50ByOrderByCreatedAtDesc();
    }

    @Transactional
    public ContactMessage updateContactStatus(UserPrincipal actor, UUID id, String status) {
        ContactMessage m = contactMessageRepository.findById(id).orElseThrow(() -> ApiException.notFound("MESSAGE_NOT_FOUND", "Message not found."));
        if (!List.of("NEW", "READ", "CLOSED").contains(status)) throw ApiException.badRequest("INVALID_STATUS", "Status must be NEW, READ or CLOSED.");
        m.setStatus(status);
        contactMessageRepository.save(m);
        auditService.log(actor.getId(), actor.getEmail(), "UPDATE_CONTACT_STATUS", "CONTACT_MESSAGE", id.toString(), details("status", status));
        return m;
    }

    @Transactional
    public SupportTicket replyTicket(UserPrincipal actor, UUID ticketId, SupportReplyRequest req) {
        SupportTicket ticket = ticketRepository.findById(ticketId).orElseThrow(() -> ApiException.notFound("TICKET_NOT_FOUND", "Support ticket not found."));
        TicketStatus old = ticket.getStatus();
        ticket.setStatus(req.status());
        if (req.response() != null && !req.response().isBlank()) ticket.setAdminResponse(req.response().trim());
        if (req.status() == TicketStatus.RESOLVED || req.status() == TicketStatus.CLOSED) ticket.setResolvedBy(actor.getId());
        ticket.setUpdatedAt(Instant.now());
        ticketRepository.save(ticket);
        auditService.log(actor.getId(), actor.getEmail(), "REPLY_TICKET", "SUPPORT_TICKET", ticketId.toString(), details("oldStatus", old.name(), "newStatus", req.status().name(), "userId", ticket.getUserId()));
        if (req.status() == TicketStatus.RESOLVED || req.status() == TicketStatus.CLOSED) {
            String message = (req.response() == null || req.response().isBlank())
                    ? "Your support ticket #" + (ticket.getTicketNumber() == null ? "" : ticket.getTicketNumber()) + " has been marked " + req.status().name().toLowerCase() + "."
                    : req.response().trim();
            notificationService.createAndEmail(ticket.getUserId(), "Support ticket #" + (ticket.getTicketNumber() == null ? "" : ticket.getTicketNumber()) + " updated",
                    message, "SUPPORT", "/app/support", true);
        } else if (req.response() != null && !req.response().isBlank()) {
            notificationService.createAndEmail(ticket.getUserId(), "Support replied to ticket #" + (ticket.getTicketNumber() == null ? "" : ticket.getTicketNumber()),
                    req.response().trim(), "SUPPORT", "/app/support", true);
        }
        return ticket;
    }

    // ---------- audit ----------

    public Map<String, Object> auditLogs(String entityType, int page, int size) {
        Page<AdminAuditLog> logs = auditLogRepository.search(entityType == null || entityType.isBlank() ? null : entityType.trim().toUpperCase(),
                PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 100)), Sort.by(Sort.Direction.DESC, "createdAt")));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("content", logs.getContent());
        result.put("page", logs.getNumber());
        result.put("size", logs.getSize());
        result.put("totalElements", logs.getTotalElements());
        result.put("totalPages", logs.getTotalPages());
        return result;
    }
}
