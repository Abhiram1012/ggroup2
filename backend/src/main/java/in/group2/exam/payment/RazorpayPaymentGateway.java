package in.group2.exam.payment;

import in.group2.exam.common.Hashing;
import in.group2.exam.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
public class RazorpayPaymentGateway implements PaymentGateway {
    private static final String BASE_URL = "https://api.razorpay.com/v1";
    private final AppProperties properties;

    private boolean configured() {
        return !properties.getRazorpay().getKeyId().isBlank() && !properties.getRazorpay().getKeySecret().isBlank();
    }

    private RestClient client() {
        return RestClient.builder()
                .baseUrl(BASE_URL)
                .defaultHeaders(h -> h.setBasicAuth(properties.getRazorpay().getKeyId(), properties.getRazorpay().getKeySecret()))
                .build();
    }

    private long toPaise(BigDecimal amount) {
        return amount.multiply(new BigDecimal("100")).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    @Override
    public String provider() {
        return "razorpay";
    }

    @Override
    @SuppressWarnings("unchecked")
    public GatewayOrder createOrder(BigDecimal amount, String currency, String receipt, Map<String, String> notes) {
        if (!configured()) throw new IllegalStateException("Razorpay keys are not configured");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("amount", toPaise(amount));
        body.put("currency", currency);
        body.put("receipt", receipt);
        body.put("payment_capture", 1);
        body.put("notes", notes);
        Map<String, Object> response = client().post().uri("/orders")
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(Map.class);
        if (response == null || response.get("id") == null) throw new IllegalStateException("Razorpay did not return an order id");
        return new GatewayOrder(String.valueOf(response.get("id")), amount, currency, properties.getRazorpay().getKeyId());
    }

    @Override
    public boolean verifyCheckoutSignature(String orderId, String paymentId, String signature) {
        if (!configured()) return false;
        String expected = Hashing.hmacSha256Hex(properties.getRazorpay().getKeySecret(), orderId + "|" + paymentId);
        return Hashing.constantTimeEquals(expected, signature);
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map<String, Object> fetchPayment(String paymentId) {
        Map<String, Object> response = client().get().uri("/payments/{id}", paymentId).retrieve().body(Map.class);
        return response == null ? Map.of() : response;
    }

    @Override
    public boolean verifyWebhookSignature(String rawBody, String signature) {
        String secret = properties.getRazorpay().getWebhookSecret();
        if (secret == null || secret.isBlank() || signature == null) return false;
        String expected = Hashing.hmacSha256Hex(secret, rawBody);
        return Hashing.constantTimeEquals(expected, signature);
    }

    @Override
    @SuppressWarnings("unchecked")
    public RefundResult refund(String paymentId, BigDecimal amount, String notes) {
        if (!configured()) throw new IllegalStateException("Razorpay keys are not configured");
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("amount", toPaise(amount));
            body.put("notes", Map.of("reason", notes == null ? "Refund" : notes));
            body.put("speed", "normal");
            Map<String, Object> response = client().post().uri("/payments/{id}/refund", paymentId)
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(Map.class);
            String refundId = response == null ? null : String.valueOf(response.get("id"));
            return new RefundResult(true, refundId, "Refund initiated with Razorpay.");
        } catch (Exception ex) {
            log.error("Razorpay refund failed for payment {}: {}", paymentId, ex.getMessage());
            return new RefundResult(false, null, "Razorpay rejected the refund. Check the payment status in the Razorpay dashboard.");
        }
    }
}
