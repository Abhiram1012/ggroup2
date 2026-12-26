package in.group2.exam.payment;

import in.group2.exam.auth.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static in.group2.exam.payment.PaymentDtos.*;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {
    private final PaymentService paymentService;

    @PostMapping("/quote")
    public QuoteResponse quote(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody QuoteRequest request) {
        return paymentService.quote(principal.getId(), request);
    }

    @PostMapping("/checkout")
    public CheckoutResponse checkout(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody CheckoutRequest request, HttpServletRequest http) {
        String ip = http.getHeader("X-Forwarded-For") != null ? http.getHeader("X-Forwarded-For").split(",")[0].trim() : http.getRemoteAddr();
        return paymentService.checkout(principal.getId(), request, ip);
    }

    @PostMapping("/dev/complete")
    public PurchaseView completeDev(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody DevCompleteRequest request) {
        return paymentService.completeDevPayment(principal.getId(), request.purchaseId());
    }

    @PostMapping("/verify")
    public PurchaseView verify(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody VerifyPaymentRequest request) {
        return paymentService.verifyPayment(principal.getId(), request);
    }

    @PostMapping("/webhook/razorpay")
    public ResponseEntity<Map<String, String>> razorpayWebhook(@RequestBody String rawBody,
                                                               @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
                                                               @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventId) {
        paymentService.handleRazorpayWebhook(rawBody, signature, eventId);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }

    @GetMapping("/mine")
    public List<PurchaseView> mine(@AuthenticationPrincipal UserPrincipal principal) {
        return paymentService.listMine(principal.getId());
    }

    @GetMapping("/{id}")
    public PurchaseView one(@AuthenticationPrincipal UserPrincipal principal, @PathVariable java.util.UUID id) {
        return paymentService.getForUser(principal.getId(), id);
    }
}
