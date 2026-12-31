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

import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class MessagingService {
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final PlatformSettingRepository settingRepository;
    private final AppProperties properties;

    public void sendEmail(String to, String subject, String body) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (!properties.isMailEnabled() || sender == null) {
            log.info("[EMAIL:DEV] to={} subject={} body={}", to, subject, body);
            return;
        }
        Thread thread = new Thread(() -> {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(settingRepository.findById("email.from").map(s -> s.getValue()).orElse("no-reply@group2.in"));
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