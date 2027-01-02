package in.group2.exam.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.group2.exam.access.AccessService;
import in.group2.exam.access.CourseEntitlement;
import in.group2.exam.access.CourseEntitlementRepository;
import in.group2.exam.auth.User;
import in.group2.exam.auth.UserRepository;
import in.group2.exam.catalog.CatalogService;
import in.group2.exam.catalog.Course;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.DiscountType;
import in.group2.exam.common.Enums.PurchaseStatus;
import in.group2.exam.config.AppProperties;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.payment.PaymentDtos.*;
import in.group2.exam.payment.PaymentGateway.GatewayOrder;
import in.group2.exam.payment.PaymentGateway.RefundResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

import static in.group2.exam.payment.PaymentDtos.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {
    private final CourseRepository courseRepository;
    private final CouponRepository couponRepository;
    private final PurchaseRepository purchaseRepository;
    private final PaymentTransactionRepository transactionRepository;
    private final CouponRedemptionRepository redemptionRepository;
    private final CourseEntitlementRepository entitlementRepository;
    private final UserRepository userRepository;
    private final AccessService accessService;
    private final CatalogService catalogService;
    private final PaymentGatewayRouter gatewayRouter;
    private final RazorpayPaymentGateway razorpayGateway;
    private final DevPaymentGateway devGateway;
    private final NotificationService notificationService;
    private final AppProperties properties;
    private final ObjectMapper objectMapper;

    private record Pricing(BigDecimal base, BigDecimal discount, BigDecimal finalAmount, Coupon coupon) {
    }

    private Course requireCourse(UUID courseId) {
        Course course = courseRepository.findByIdAndDeletedAtIsNull(courseId)
                .orElseThrow(() -> ApiException.notFound("COURSE_NOT_FOUND", "That course was not found."));
        if (!course.isPublished()) throw ApiException.notFound("COURSE_NOT_FOUND", "That course is not available.");
        return course;
    }

    private Pricing price(Course course, String couponCode, UUID userId, boolean lockCoupon) {
        BigDecimal base = course.getPrice().setScale(2, RoundingMode.HALF_UP);
        if (couponCode == null || couponCode.isBlank()) return new Pricing(base, BigDecimal.ZERO.setScale(2), base, null);
        String code = couponCode.trim().toUpperCase();
        Optional<Coupon> found = lockCoupon ? couponRepository.findByCodeForUpdate(code) : couponRepository.findByCodeIgnoreCase(code);
        Coupon coupon = found.orElseThrow(() -> ApiException.badRequest("INVALID_COUPON", "This voucher code is not valid. Check the code and try again."));
        Instant now = Instant.now();
        if (coupon.getValidUntil() != null && coupon.getValidUntil().isBefore(now)) {
            throw ApiException.badRequest("COUPON_EXPIRED", "This voucher has expired (Voucher Expired).");
        }
        if (!coupon.isActive()) throw ApiException.badRequest("INVALID_COUPON", "This voucher is disabled and cannot be used.");
        if (coupon.getValidFrom().isAfter(now)) throw ApiException.badRequest("INVALID_COUPON", "This voucher is not active yet.");
        if (coupon.getCourseId() != null && !coupon.getCourseId().equals(course.getId())) {
            throw ApiException.badRequest("COUPON_NOT_APPLICABLE", "This voucher is not valid for the selected course.");
        }
        if (coupon.getMaxUses() > 0 && coupon.getUsedCount() >= coupon.getMaxUses()) {
            throw ApiException.badRequest("COUPON_EXHAUSTED", "Offer Closed — this voucher has reached its redemption limit.");
        }
        if (redemptionRepository.countByCouponIdAndUserId(coupon.getId(), userId) >= coupon.getPerUserLimit()) {
            throw ApiException.badRequest("COUPON_LIMIT_REACHED", "You have already used this voucher the maximum number of times.");
        }
        BigDecimal discount;
        if (coupon.getDiscountType() == DiscountType.PERCENT) {
            discount = base.multiply(coupon.getDiscountValue()).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
            if (coupon.getMaxDiscount() != null && discount.compareTo(coupon.getMaxDiscount()) > 0) discount = coupon.getMaxDiscount();
        } else {
            discount = coupon.getDiscountValue();
        }
        discount = discount.min(base).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        return new Pricing(base, discount, base.subtract(discount).setScale(2, RoundingMode.HALF_UP), coupon);
    }

    @Transactional(readOnly = true)
    public QuoteResponse quote(UUID userId, QuoteRequest request) {
        Course course = requireCourse(request.courseId());
        CourseEntitlement existing = entitlementRepository.findByUserIdAndCourseId(userId, course.getId()).orElse(null);
        boolean renewal = existing != null;
        Instant currentExpiry = existing != null && existing.isActive() && existing.getRevokedAt() == null ? existing.getExpiresAt() : null;
        if (!course.isPurchaseEnabled()) {
            return new QuoteResponse(course.getId(), course.getName(), course.getPrice(), course.getOriginalPrice(), BigDecimal.ZERO, course.getPrice(), course.getCurrency(),
                    course.getAccessDays(), course.isLifetimeAccess(), null, null, renewal, currentExpiry, false,
                    "Purchases for this course are currently closed. Please check back later.");
        }
        Pricing pricing = price(course, request.couponCode(), userId, false);
        return new QuoteResponse(course.getId(), course.getName(), pricing.base(), course.getOriginalPrice(), pricing.discount(), pricing.finalAmount(), course.getCurrency(),
                course.getAccessDays(), course.isLifetimeAccess(), pricing.coupon() == null ? null : pricing.coupon().getCode(),
                pricing.coupon() == null ? null : pricing.coupon().getDescription(), renewal, currentExpiry, true, null);
    }

    @Transactional
    public CheckoutResponse checkout(UUID userId, CheckoutRequest request, String ip) {
        Course course = requireCourse(request.courseId());
        if (!course.isPurchaseEnabled()) {
            throw ApiException.badRequest("PURCHASE_DISABLED", "Purchases for this course are currently closed.");
        }
        Pricing pricing = price(course, request.couponCode(), userId, true);
        boolean freeCheckout = pricing.finalAmount().compareTo(BigDecimal.ZERO) == 0;
        PaymentGateway gateway = freeCheckout ? null : gatewayRouter.active();
        CourseEntitlement existing = entitlementRepository.findByUserIdAndCourseId(userId, course.getId()).orElse(null);
        Instant now = Instant.now();

        Purchase purchase = new Purchase();
        purchase.setUserId(userId);
        purchase.setCourseId(course.getId());
        purchase.setCouponId(pricing.coupon() == null ? null : pricing.coupon().getId());
        purchase.setBaseAmount(pricing.base());
        purchase.setDiscountAmount(pricing.discount());
        purchase.setFinalAmount(pricing.finalAmount());
        purchase.setCurrency(course.getCurrency());
        purchase.setStatus(PurchaseStatus.PENDING);
        purchase.setProvider(freeCheckout ? "voucher" : gateway.provider());
        purchase.setRenewal(existing != null);
        purchase.setCreatedAt(now);
        purchase.setUpdatedAt(now);
        purchaseRepository.save(purchase);

        if (pricing.coupon() != null) {
            pricing.coupon().setUsedCount(pricing.coupon().getUsedCount() + 1);
            couponRepository.save(pricing.coupon());
            CouponRedemption redemption = new CouponRedemption();
            redemption.setCouponId(pricing.coupon().getId());
            redemption.setUserId(userId);
            redemption.setPurchaseId(purchase.getId());
            redemptionRepository.save(redemption);
        }

        if (freeCheckout) {
            String syntheticPaymentId = "free_" + purchase.getId();
            purchase.setProviderOrderId("free_order_" + purchase.getId());
            purchaseRepository.save(purchase);
            markPaid(purchase, syntheticPaymentId, Map.of("freeCheckout", true));
            return new CheckoutResponse(purchase.getId(), purchase.getProvider(), purchase.getProviderOrderId(), null, BigDecimal.ZERO,
                    purchase.getCurrency(), course.getName(), PurchaseStatus.PAID.name(), false);
        }

        GatewayOrder order;
        try {
            order = gateway.createOrder(pricing.finalAmount(), purchase.getCurrency(), "rc" + purchase.getId().toString().replace("-", ""),
                    Map.of("purchaseId", purchase.getId().toString(), "courseCode", course.getCode(), "userId", userId.toString()));
        } catch (Exception ex) {
            log.error("Could not create payment order for purchase {}: {}", purchase.getId(), ex.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_GATEWAY_ERROR", "We could not start the payment right now. Please try again in a moment.");
        }
        purchase.setProviderOrderId(order.orderId());
        purchase.setUpdatedAt(Instant.now());
        purchaseRepository.save(purchase);
        recordTransaction(purchase, gateway.provider(), order.orderId(), null, "ORDER_CREATED", pricing.finalAmount(), "CREATED",
                "order:" + order.orderId(), Map.of("receipt", "rc" + purchase.getId().toString().replace("-", "")));
        return new CheckoutResponse(purchase.getId(), gateway.provider(), order.orderId(), order.gatewayKeyId(), pricing.finalAmount(),
                purchase.getCurrency(), course.getName(), PurchaseStatus.PENDING.name(), "dev".equals(gateway.provider()));
    }

    @Transactional
    public PurchaseView completeDevPayment(UUID userId, UUID purchaseId) {
        if (!properties.isDevMode() || !gatewayRouter.isDevActive()) {
            throw ApiException.forbidden("DEV_PAYMENT_DISABLED", "Simulated payments are disabled.");
        }
        Purchase purchase = purchaseRepository.findByIdForUpdate(purchaseId)
                .filter(p -> p.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("PURCHASE_NOT_FOUND", "Purchase not found."));
        if (purchase.getStatus() == PurchaseStatus.PAID) return toView(purchase);
        if (purchase.getStatus() != PurchaseStatus.PENDING) throw ApiException.conflict("PURCHASE_NOT_PAYABLE", "This purchase can no longer be paid.");
        markPaid(purchase, "devpay_" + UUID.randomUUID().toString().replace("-", ""), Map.of("simulated", true));
        return toView(purchase);
    }

    @Transactional
    public PurchaseView verifyPayment(UUID userId, VerifyPaymentRequest request) {
        Purchase purchase = purchaseRepository.findByIdForUpdate(request.purchaseId())
                .filter(p -> p.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("PURCHASE_NOT_FOUND", "Purchase not found."));
        if (purchase.getStatus() == PurchaseStatus.PAID) {
            if (request.providerPaymentId().equals(purchase.getProviderPaymentId())) return toView(purchase);
            throw ApiException.conflict("ALREADY_PAID", "This purchase is already paid.");
        }
        if (purchase.getStatus() != PurchaseStatus.PENDING) throw ApiException.conflict("PURCHASE_NOT_PAYABLE", "This purchase can no longer be paid.");
        if (!"razorpay".equals(purchase.getProvider())) throw ApiException.badRequest("INVALID_PAYMENT_FLOW", "This purchase does not use Razorpay.");
        if (!request.providerOrderId().equals(purchase.getProviderOrderId())) {
            throw ApiException.badRequest("ORDER_MISMATCH", "The payment does not belong to this purchase.");
        }
        if (!razorpayGateway.verifyCheckoutSignature(request.providerOrderId(), request.providerPaymentId(), request.signature())) {
            throw ApiException.badRequest("INVALID_SIGNATURE", "Payment verification failed. If money was deducted, contact support with your payment ID.");
        }
        Map<String, Object> payment;
        try {
            payment = razorpayGateway.fetchPayment(request.providerPaymentId());
        } catch (Exception ex) {
            log.error("Razorpay payment fetch failed: {}", ex.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_VERIFICATION_UNAVAILABLE", "We could not confirm the payment with Razorpay. Please wait a moment.");
        }
        String status = String.valueOf(payment.get("status"));
        if (!"captured".equals(status) && !"authorized".equals(status)) {
            throw ApiException.badRequest("PAYMENT_NOT_CAPTURED", "The payment is not complete yet. Please wait or contact support.");
        }
        Object amountObj = payment.get("amount");
        long expectedPaise = purchase.getFinalAmount().multiply(new BigDecimal("100")).longValueExact();
        if (!(amountObj instanceof Number) || ((Number) amountObj).longValue() != expectedPaise) {
            log.error("Payment amount mismatch for purchase {}: expected {} paise", purchase.getId(), expectedPaise);
            throw ApiException.badRequest("AMOUNT_MISMATCH", "The paid amount does not match the order. Please contact support.");
        }
        if (!request.providerOrderId().equals(String.valueOf(payment.get("order_id")))) {
            throw ApiException.badRequest("ORDER_MISMATCH", "The payment does not belong to this purchase.");
        }
        markPaid(purchase, request.providerPaymentId(), payment);
        return toView(purchase);
    }

    /**
     * Idempotently marks a pending purchase as paid, activates course access and writes an immutable transaction.
     * Callers must hold a row lock on the purchase.
     */
    private void markPaid(Purchase purchase, String providerPaymentId, Map<String, Object> payload) {
        if (purchase.getStatus() == PurchaseStatus.PAID) return;
        if (purchase.getStatus() != PurchaseStatus.PENDING && purchase.getStatus() != PurchaseStatus.FAILED) {
            throw ApiException.conflict("PURCHASE_NOT_PAYABLE", "This purchase cannot be marked as paid.");
        }
        Course course = courseRepository.findByIdAndDeletedAtIsNull(purchase.getCourseId())
                .orElseThrow(() -> new IllegalStateException("Course for purchase is missing"));
        Instant now = Instant.now();
        CourseEntitlement entitlement = accessService.grantFromPurchase(purchase.getUserId(), course, purchase.getId());
        purchase.setProviderPaymentId(providerPaymentId);
        purchase.setStatus(PurchaseStatus.PAID);
        purchase.setPaidAt(now);
        purchase.setAccessStartsAt(entitlement.getStartsAt());
        purchase.setAccessExpiresAt(entitlement.getExpiresAt());
        purchase.setUpdatedAt(now);
        purchaseRepository.save(purchase);
        recordTransaction(purchase, purchase.getProvider(), purchase.getProviderOrderId(), providerPaymentId, "PAYMENT_SUCCESS",
                purchase.getFinalAmount(), "CAPTURED", "purchase:" + purchase.getId() + ":paid", payload);

        String expiryText = entitlement.getExpiresAt() == null ? "lifetime access" : "access until " + entitlement.getExpiresAt();
        notificationService.createAndEmail(purchase.getUserId(), "Payment successful — " + course.getName(),
                "Your payment of " + purchase.getCurrency() + " " + purchase.getFinalAmount() + " was verified. " + course.getName() + " is now active in My Courses (" + expiryText + ").",
                "PAYMENT", "/app/courses/" + course.getSlug(), true);
    }

    private void recordTransaction(Purchase purchase, String provider, String orderId, String paymentId, String eventType,
                                   BigDecimal amount, String status, String idempotencyKey, Map<String, Object> payload) {
        if (transactionRepository.existsByIdempotencyKey(idempotencyKey)) return;
        PaymentTransaction tx = new PaymentTransaction();
        tx.setPurchaseId(purchase == null ? null : purchase.getId());
        tx.setUserId(purchase == null ? null : purchase.getUserId());
        tx.setProvider(provider);
        tx.setProviderOrderId(orderId);
        tx.setProviderPaymentId(paymentId);
        tx.setEventType(eventType);
        tx.setAmount(amount);
        tx.setCurrency(purchase == null ? "INR" : purchase.getCurrency());
        tx.setStatus(status);
        tx.setIdempotencyKey(idempotencyKey);
        tx.setPayload(payload);
        transactionRepository.save(tx);
    }

    @Transactional
    public void handleRazorpayWebhook(String rawBody, String signature, String eventId) {
        if (!razorpayGateway.verifyWebhookSignature(rawBody, signature)) {
            throw ApiException.badRequest("INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed.");
        }
        Map<String, Object> payload;
        try {
            payload = objectMapper.readValue(rawBody, new com.fasterxml.jackson.core.type.TypeReference<>() { });
        } catch (Exception ex) {
            throw ApiException.badRequest("INVALID_WEBHOOK_BODY", "Webhook body could not be parsed.");
        }
        String event = String.valueOf(payload.getOrDefault("event", ""));
        @SuppressWarnings("unchecked")
        Map<String, Object> payloadNode = (Map<String, Object>) payload.getOrDefault("payload", Map.of());
        @SuppressWarnings("unchecked")
        Map<String, Object> paymentNode = (Map<String, Object>) payloadNode.getOrDefault("payment", Map.of());
        @SuppressWarnings("unchecked")
        Map<String, Object> entity = (Map<String, Object>) paymentNode.getOrDefault("entity", Map.of());
        if (entity.isEmpty()) return;
        String orderId = String.valueOf(entity.get("order_id"));
        String paymentId = String.valueOf(entity.get("id"));
        String idempotency = "razorpay_wh:" + (eventId != null && !eventId.isBlank() ? eventId : event + ":" + paymentId + ":" + entity.get("status"));
        if (transactionRepository.existsByIdempotencyKey(idempotency)) return;

        if ("payment.captured".equals(event) || "order.paid".equals(event)) {
            Purchase purchase = purchaseRepository.findByProviderOrderIdForUpdate(orderId).orElse(null);
            if (purchase == null) {
                log.warn("Razorpay webhook for unknown order {}", orderId);
                return;
            }
            if (purchase.getStatus() == PurchaseStatus.PAID) {
                recordTransaction(purchase, "razorpay", orderId, paymentId, "WEBHOOK_DUPLICATE", purchase.getFinalAmount(), "IGNORED", idempotency, payload);
                return;
            }
            long expectedPaise = purchase.getFinalAmount().multiply(new BigDecimal("100")).longValueExact();
            Object amountObj = entity.get("amount");
            if (!(amountObj instanceof Number) || ((Number) amountObj).longValue() != expectedPaise) {
                log.error("Razorpay webhook amount mismatch for order {}: expected {} paise, got {}", orderId, expectedPaise, amountObj);
                throw ApiException.badRequest("AMOUNT_MISMATCH", "Webhook amount does not match the purchase.");
            }
            markPaid(purchase, paymentId, payload);
            recordTransaction(purchase, "razorpay", orderId, paymentId, "WEBHOOK_PAYMENT_CAPTURED", purchase.getFinalAmount(), "PROCESSED", idempotency, payload);
        } else if ("payment.failed".equals(event)) {
            Purchase purchase = purchaseRepository.findByProviderOrderIdForUpdate(orderId).orElse(null);
            if (purchase == null || purchase.getStatus() != PurchaseStatus.PENDING) return;
            purchase.setStatus(PurchaseStatus.FAILED);
            purchase.setUpdatedAt(Instant.now());
            purchaseRepository.save(purchase);
            releaseCoupon(purchase);
            recordTransaction(purchase, "razorpay", orderId, paymentId, "PAYMENT_FAILED", purchase.getFinalAmount(), "FAILED", idempotency,
                    Map.of("reason", String.valueOf(entity.getOrDefault("error_description", "Payment failed"))));
        }
    }

    private void releaseCoupon(Purchase purchase) {
        if (purchase.getCouponId() == null) return;
        couponRepository.findByIdForUpdate(purchase.getCouponId()).ifPresent(coupon -> {
            coupon.setUsedCount(Math.max(0, coupon.getUsedCount() - 1));
            couponRepository.save(coupon);
        });
        redemptionRepository.deleteByPurchaseId(purchase.getId());
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 120_000)
    @Transactional
    public void cancelStalePendingPurchases() {
        Instant cutoff = Instant.now().minus(Duration.ofMinutes(30));
        List<Purchase> stale = purchaseRepository.findByStatusAndCreatedAtBefore(PurchaseStatus.PENDING, cutoff);
        for (Purchase purchase : stale) {
            purchase.setStatus(PurchaseStatus.CANCELLED);
            purchase.setUpdatedAt(Instant.now());
            purchaseRepository.save(purchase);
            releaseCoupon(purchase);
        }
        if (!stale.isEmpty()) log.info("Cancelled {} stale pending purchases", stale.size());
    }

    @Transactional
    public PurchaseView refund(UUID purchaseId, UUID actorId, String reason) {
        Purchase purchase = purchaseRepository.findByIdForUpdate(purchaseId)
                .orElseThrow(() -> ApiException.notFound("PURCHASE_NOT_FOUND", "Purchase not found."));
        if (purchase.getStatus() != PurchaseStatus.PAID) {
            throw ApiException.conflict("NOT_REFUNDABLE", "Only a successful payment can be refunded.");
        }
        String refundId = null;
        if (purchase.getFinalAmount().compareTo(BigDecimal.ZERO) > 0 && "razorpay".equals(purchase.getProvider())) {
            RefundResult result = razorpayGateway.refund(purchase.getProviderPaymentId(), purchase.getFinalAmount(), reason);
            if (!result.accepted()) throw new ApiException(HttpStatus.BAD_GATEWAY, "REFUND_FAILED", result.message());
            refundId = result.refundId();
        }
        Instant now = Instant.now();
        purchase.setStatus(PurchaseStatus.REFUNDED);
        purchase.setRefundedAt(now);
        purchase.setUpdatedAt(now);
        purchaseRepository.save(purchase);
        entitlementRepository.findByUserIdAndCourseId(purchase.getUserId(), purchase.getCourseId())
                .filter(e -> purchase.getId().equals(e.getPurchaseId()) && e.isActive())
                .ifPresent(e -> accessService.revoke(purchase.getUserId(), purchase.getCourseId(), actorId, "Access revoked after refund " + purchase.getId()));
        recordTransaction(purchase, purchase.getProvider(), purchase.getProviderOrderId(), purchase.getProviderPaymentId(), "REFUND",
                purchase.getFinalAmount(), "REFUNDED", "refund:" + purchase.getId(), Map.of("reason", reason == null ? "" : reason, "refundId", refundId == null ? "" : refundId, "actorId", actorId.toString()));
        Course course = courseRepository.findById(purchase.getCourseId()).orElse(null);
        notificationService.createAndEmail(purchase.getUserId(), "Refund processed",
                "Your payment for " + (course == null ? "a course" : course.getName()) + " was refunded. Course access has been removed. Your bank may take 5–7 working days to credit the amount.",
                "PAYMENT", "/app/purchases", true);
        return toView(purchase);
    }

    public List<PurchaseView> listMine(UUID userId) {
        return purchaseRepository.findByUserIdOrderByCreatedAtDesc(userId).stream().map(this::toView).toList();
    }

    public PurchaseView getForUser(UUID userId, UUID purchaseId) {
        Purchase purchase = purchaseRepository.findByIdAndUserId(purchaseId, userId)
                .orElseThrow(() -> ApiException.notFound("PURCHASE_NOT_FOUND", "Purchase not found."));
        return toView(purchase);
    }

    public PurchaseView toView(Purchase p) {
        Course course = courseRepository.findById(p.getCourseId()).orElse(null);
        User user = userRepository.findById(p.getUserId()).orElse(null);
        String couponCode = p.getCouponId() == null ? null : couponRepository.findById(p.getCouponId()).map(Coupon::getCode).orElse(null);
        CourseEntitlement entitlement = entitlementRepository.findByUserIdAndCourseId(p.getUserId(), p.getCourseId()).orElse(null);
        boolean accessActive = entitlement != null && entitlement.isUsableAt(Instant.now()) && p.getId().equals(entitlement.getPurchaseId());
        boolean lifetime = accessActive && entitlement.getExpiresAt() == null;
        return new PurchaseView(p.getId(), p.getCourseId(), course == null ? "Course" : course.getName(), course == null ? "" : course.getSlug(),
                user == null ? "" : user.getFullName(), user == null ? "" : user.getEmail(), p.getBaseAmount(), p.getDiscountAmount(),
                p.getFinalAmount(), p.getCurrency(), p.getStatus().name(), p.getProvider(), p.getProviderOrderId(), p.getProviderPaymentId(),
                couponCode, p.isRenewal(), p.getCreatedAt(), p.getPaidAt(), p.getRefundedAt(), p.getAccessStartsAt(), p.getAccessExpiresAt(),
                lifetime, accessActive);
    }
}
