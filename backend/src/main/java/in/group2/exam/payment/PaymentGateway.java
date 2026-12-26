package in.group2.exam.payment;

import java.math.BigDecimal;
import java.util.Map;

public interface PaymentGateway {
    String provider();

    GatewayOrder createOrder(BigDecimal amount, String currency, String receipt, Map<String, String> notes);

    boolean verifyCheckoutSignature(String orderId, String paymentId, String signature);

    Map<String, Object> fetchPayment(String paymentId);

    boolean verifyWebhookSignature(String rawBody, String signature);

    RefundResult refund(String paymentId, BigDecimal amount, String notes);

    record GatewayOrder(String orderId, BigDecimal amount, String currency, String gatewayKeyId) {
    }

    record RefundResult(boolean accepted, String refundId, String message) {
    }
}
