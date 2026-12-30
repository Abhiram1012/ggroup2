package in.group2.exam.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.group2.exam.access.AccessService;
import in.group2.exam.access.CourseEntitlementRepository;
import in.group2.exam.auth.UserRepository;
import in.group2.exam.catalog.CatalogService;
import in.group2.exam.catalog.Course;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.DiscountType;
import in.group2.exam.config.AppProperties;
import in.group2.exam.notification.NotificationService;
import in.group2.exam.payment.PaymentDtos.QuoteRequest;
import in.group2.exam.payment.PaymentDtos.QuoteResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentServicePricingTest {

    @Mock private CourseRepository courseRepository;
    @Mock private CouponRepository couponRepository;
    @Mock private PurchaseRepository purchaseRepository;
    @Mock private PaymentTransactionRepository transactionRepository;
    @Mock private CouponRedemptionRepository redemptionRepository;
    @Mock private CourseEntitlementRepository entitlementRepository;
    @Mock private UserRepository userRepository;
    @Mock private AccessService accessService;
    @Mock private CatalogService catalogService;
    @Mock private PaymentGatewayRouter gatewayRouter;
    @Mock private RazorpayPaymentGateway razorpayGateway;
    @Mock private DevPaymentGateway devGateway;
    @Mock private NotificationService notificationService;
    @Mock private AppProperties properties;
    @Mock private ObjectMapper objectMapper;

    @InjectMocks
    private PaymentService paymentService;

    private final UUID userId = UUID.randomUUID();

    private Course course(String price, String originalPrice) {
        Course c = new Course();
        c.setId(UUID.randomUUID());
        c.setName("APPSC Group 2 - Prelims");
        c.setPrice(new BigDecimal(price));
        c.setOriginalPrice(new BigDecimal(originalPrice));
        c.setCurrency("INR");
        c.setAccessDays(365);
        c.setPublished(true);
        c.setPurchaseEnabled(true);
        return c;
    }

    private Coupon coupon(String code, DiscountType type, String value) {
        Coupon c = new Coupon();
        c.setId(UUID.randomUUID());
        c.setCode(code);
        c.setDiscountType(type);
        c.setDiscountValue(new BigDecimal(value));
        c.setActive(true);
        c.setMaxUses(100);
        c.setPerUserLimit(1);
        c.setValidFrom(Instant.now().minusSeconds(3600));
        return c;
    }

    @BeforeEach
    void emptyEntitlements() {
        org.mockito.Mockito.lenient().when(entitlementRepository.findByUserIdAndCourseId(any(), any())).thenReturn(Optional.empty());
    }

    @Test
    void couponDefaultsToHundredRedemptions() {
        assertEquals(100, new Coupon().getMaxUses());
    }

    @Test
    void quoteReturnsOfferPriceAndOriginalPriceForPrelims() {
        Course prelims = course("499.00", "999.00");
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));

        QuoteResponse quote = paymentService.quote(userId, new QuoteRequest(prelims.getId(), null));

        assertEquals(0, new BigDecimal("499.00").compareTo(quote.baseAmount()));
        assertEquals(0, new BigDecimal("999.00").compareTo(quote.originalPrice()));
        assertEquals(0, BigDecimal.ZERO.compareTo(quote.discountAmount()));
        assertEquals(0, new BigDecimal("499.00").compareTo(quote.finalAmount()));
        assertNull(quote.couponCode());
        assertTrue(quote.canPurchase());
    }

    @Test
    void quoteReturnsCombinedOfferPrice() {
        Course combined = course("799.00", "1799.00");
        when(courseRepository.findByIdAndDeletedAtIsNull(combined.getId())).thenReturn(Optional.of(combined));

        QuoteResponse quote = paymentService.quote(userId, new QuoteRequest(combined.getId(), ""));

        assertEquals(0, new BigDecimal("799.00").compareTo(quote.finalAmount()));
        assertEquals(0, new BigDecimal("1799.00").compareTo(quote.originalPrice()));
    }

    @Test
    void validVoucherDiscountIsAppliedOnTopOfOfferPrice() {
        Course prelims = course("499.00", "999.00");
        Coupon voucher = coupon("SAVE100", DiscountType.FIXED, "100.00");
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));
        when(couponRepository.findByCodeIgnoreCase("SAVE100")).thenReturn(Optional.of(voucher));
        when(redemptionRepository.countByCouponIdAndUserId(any(), any())).thenReturn(0L);

        QuoteResponse quote = paymentService.quote(userId, new QuoteRequest(prelims.getId(), " save100 "));

        assertEquals(0, new BigDecimal("100.00").compareTo(quote.discountAmount()));
        assertEquals(0, new BigDecimal("399.00").compareTo(quote.finalAmount()));
        assertEquals("SAVE100", quote.couponCode());
    }

    @Test
    void voucherAtRedemptionLimitReturnsOfferClosed() {
        Course prelims = course("499.00", "999.00");
        Coupon voucher = coupon("LIMITED", DiscountType.PERCENT, "10");
        voucher.setUsedCount(100);
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));
        when(couponRepository.findByCodeIgnoreCase("LIMITED")).thenReturn(Optional.of(voucher));

        ApiException ex = assertThrows(ApiException.class, () -> paymentService.quote(userId, new QuoteRequest(prelims.getId(), "LIMITED")));
        assertEquals("COUPON_EXHAUSTED", ex.getCode());
        assertTrue(ex.getMessage().contains("Offer Closed"));
    }

    @Test
    void expiredVoucherIsRejected() {
        Course prelims = course("499.00", "999.00");
        Coupon voucher = coupon("OLD", DiscountType.FIXED, "50.00");
        voucher.setValidUntil(Instant.now().minusSeconds(60));
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));
        when(couponRepository.findByCodeIgnoreCase("OLD")).thenReturn(Optional.of(voucher));

        ApiException ex = assertThrows(ApiException.class, () -> paymentService.quote(userId, new QuoteRequest(prelims.getId(), "OLD")));
        assertEquals("COUPON_EXPIRED", ex.getCode());
        assertTrue(ex.getMessage().contains("Voucher Expired"));
    }

    @Test
    void invalidVoucherCodeIsRejected() {
        Course prelims = course("499.00", "999.00");
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));
        when(couponRepository.findByCodeIgnoreCase("NOPE")).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> paymentService.quote(userId, new QuoteRequest(prelims.getId(), "NOPE")));
        assertEquals("INVALID_COUPON", ex.getCode());
    }

    @Test
    void perStudentLimitIsEnforced() {
        Course prelims = course("499.00", "999.00");
        Coupon voucher = coupon("ONCE", DiscountType.FIXED, "50.00");
        when(courseRepository.findByIdAndDeletedAtIsNull(prelims.getId())).thenReturn(Optional.of(prelims));
        when(couponRepository.findByCodeIgnoreCase("ONCE")).thenReturn(Optional.of(voucher));
        when(redemptionRepository.countByCouponIdAndUserId(any(), any())).thenReturn(1L);

        ApiException ex = assertThrows(ApiException.class, () -> paymentService.quote(userId, new QuoteRequest(prelims.getId(), "ONCE")));
        assertEquals("COUPON_LIMIT_REACHED", ex.getCode());
    }
}
