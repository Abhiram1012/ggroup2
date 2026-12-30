package in.group2.exam.payment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class PaymentDtos {
    private PaymentDtos() {
    }

    public record QuoteRequest(@NotNull UUID courseId, @Size(max = 40) String couponCode) {
    }

    public record QuoteResponse(
            UUID courseId, String courseTitle, BigDecimal baseAmount, BigDecimal originalPrice, BigDecimal discountAmount, BigDecimal finalAmount,
            String currency, int accessDays, boolean lifetimeAccess, String couponCode, String couponDescription,
            boolean renewal, Instant currentExpiry, boolean canPurchase, String message
    ) {
    }

    public record CheckoutRequest(@NotNull UUID courseId, @Size(max = 40) String couponCode) {
    }

    public record CheckoutResponse(
            UUID purchaseId, String provider, String providerOrderId, String gatewayKeyId, BigDecimal amount,
            String currency, String courseTitle, String status, boolean devMode
    ) {
    }

    public record VerifyPaymentRequest(
            @NotNull UUID purchaseId,
            @NotBlank String providerOrderId,
            @NotBlank String providerPaymentId,
            @NotBlank String signature
    ) {
    }

    public record DevCompleteRequest(@NotNull UUID purchaseId) {
    }

    public record PurchaseView(
            UUID id, UUID courseId, String courseTitle, String courseSlug, String studentName, String studentEmail,
            BigDecimal baseAmount, BigDecimal discountAmount, BigDecimal finalAmount, String currency, String status,
            String provider, String providerOrderId, String providerPaymentId, String couponCode, boolean renewal,
            Instant createdAt, Instant paidAt, Instant refundedAt, Instant accessStartsAt, Instant accessExpiresAt,
            boolean accessLifetime, boolean accessActive
    ) {
    }
}
