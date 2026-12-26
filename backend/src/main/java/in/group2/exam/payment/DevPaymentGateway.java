package in.group2.exam.payment;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

/**
 * Local development gateway. It never touches real money.
 * It is only used when APP_DEV_MODE=true and the configured provider is "dev".
 */
@Component
public class DevPaymentGateway implements PaymentGateway {
    @Override
    public String provider() {
        return "dev";
    }

    @Override
    public GatewayOrder createOrder(BigDecimal amount, String currency, String receipt, Map<String, String> notes) {
        return new GatewayOrder("dev_order_" + UUID.randomUUID().toString().replace("-", ""), amount, currency, null);
    }

    @Override
    public boolean verifyCheckoutSignature(String orderId, String paymentId, String signature) {
        return "dev".equals(paymentId) || signature != null;
    }

    @Override
    public Map<String, Object> fetchPayment(String paymentId) {
        return Map.of("id", paymentId, "status", "captured");
    }

    @Override
    public boolean verifyWebhookSignature(String rawBody, String signature) {
        return true;
    }

    @Override
    public RefundResult refund(String paymentId, BigDecimal amount, String notes) {
        return new RefundResult(true, "dev_refund_" + UUID.randomUUID().toString().replace("-", ""), "Refund recorded in development mode.");
    }
}
