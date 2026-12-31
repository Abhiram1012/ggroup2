package in.group2.exam.notification;

import in.group2.exam.admin.PlatformSettingRepository;
import in.group2.exam.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class MessagingService {
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final PlatformSettingRepository settingRepository;
    private final AppProperties properties;

    public void sendEmail(String to, String subject, String body) {
        String from = settingRepository.findById("email.from").map(s -> s.getValue()).orElse("support@group2.in");
        String brevoKey = properties.getBrevoApiKey();
        if (brevoKey != null && !brevoKey.isBlank()) {
            Thread thread = new Thread(() -> {
                try {
                    RestClient.create().post()
                            .uri("https://api.brevo.com/v3/smtp/email")
                            .header("api-key", brevoKey)
                            .header("accept", "application/json")
                            .body(Map.of(
                                    "sender", Map.of("name", "group2.in", "email", extractEmail(from)),
                                    "to", List.of(Map.of("email", to)),
                                    "subject", subject,
                                    "textContent", body
                            ))
                            .retrieve()
                            .toBodilessEntity();
                    log.info("Email sent via Brevo to {}", to);
                } catch (Exception ex) {
                    log.error("Brevo email delivery failed to {}: {}", to, ex.getMessage());
                }
            }, "brevo-email-sender");
            thread.setDaemon(true);
            thread.start();
            return;
        }
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (!properties.isMailEnabled() || sender == null) {
            log.info("[EMAIL:DEV] to={} subject={} body={}", to, subject, body);
            return;
        }
        Thread thread = new Thread(() -> {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(from);
                message.setTo(to);
                message.setSubject(subject);
                message.setText(body);
                sender.send(message);
                log.info("Email sent to {}", to);
            } catch (Exception ex) {
                log.error("Email delivery failed to {}: {}", to, ex.getMessage());
            }
        }, "email-sender");
        thread.setDaemon(true);
        thread.start();
    }

    private String extractEmail(String from) {
        if (from == null || from.isBlank()) return "support@group2.in";
        int lt = from.indexOf('<');
        int gt = from.indexOf('>');
        if (lt >= 0 && gt > lt) return from.substring(lt + 1, gt).trim();
        return from.trim();
    }

    public void sendSms(String phone, String message) {
        AppProperties.Sms sms = properties.getSms();
        if (!"webhook".equalsIgnoreCase(sms.getProvider()) || sms.getApiUrl().isBlank() || sms.getApiKey().isBlank()) {
            log.info("[SMS:DEV] to={} message={}", phone, message);
            return;
        }
        Thread thread = new Thread(() -> {
            try {
                RestClient.create().post()
                        .uri(sms.getApiUrl())
                        .header("Authorization", "Bearer " + sms.getApiKey())
                        .body(Map.of("to", phone, "message", message, "senderId", settingRepository.findById("sms.senderId").map(s -> s.getValue()).orElse("GROUP2")))
                        .retrieve()
                        .toBodilessEntity();
            } catch (Exception ex) {
                log.error("SMS delivery failed to {}: {}", phone, ex.getMessage());
            }
        }, "sms-sender");
        thread.setDaemon(true);
        thread.start();
    }
}