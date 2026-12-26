package in.group2.exam.payment;

import in.group2.exam.catalog.CatalogService;
import in.group2.exam.common.ApiException;
import in.group2.exam.config.AppProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PaymentGatewayRouter {
    private final DevPaymentGateway devGateway;
    private final RazorpayPaymentGateway razorpayGateway;
    private final CatalogService catalogService;
    private final AppProperties properties;

    public PaymentGateway active() {
        String configured = catalogService.setting("payments.provider", "dev").trim().toLowerCase();
        if ("razorpay".equals(configured)) {
            if (razorpayGateway.provider().equals("razorpay") && razorpayKeysPresent()) return razorpayGateway;
            if (properties.isDevMode()) return devGateway;
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENTS_NOT_CONFIGURED", "Online payments are not configured yet. Please contact support.");
        }
        if ("dev".equals(configured) && properties.isDevMode()) return devGateway;
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENTS_NOT_CONFIGURED", "Online payments are not configured yet. Please contact support.");
    }

    private boolean razorpayKeysPresent() {
        return !properties.getRazorpay().getKeyId().isBlank() && !properties.getRazorpay().getKeySecret().isBlank();
    }

    public boolean isDevActive() {
        return "dev".equals(active().provider());
    }
}
