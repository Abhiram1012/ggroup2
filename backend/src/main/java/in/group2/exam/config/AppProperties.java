package in.group2.exam.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private String frontendUrl = "http://localhost:3001";
    private String backendUrl = "http://localhost:8080";
    private boolean devMode = true;
    private boolean mailEnabled = false;
    private List<String> corsAllowedOrigins = new ArrayList<>(List.of("http://localhost:3001", "http://localhost:5173"));
    private Seed seed = new Seed();
    private Jwt jwt = new Jwt();
    private Cookie cookie = new Cookie();
    private Storage storage = new Storage();
    private Ai ai = new Ai();
    private Razorpay razorpay = new Razorpay();
    private Sms sms = new Sms();
    private Security security = new Security();

    @Data
    public static class Seed {
        private boolean enabled = true;
        private String adminEmail = "admin@group2.in";
        private String adminPassword = "Admin@12345";
        private String studentEmail = "student@group2.in";
        private String studentPassword = "Student@123";
    }

    @Data
    public static class Jwt {
        private String secret = "dev-only-group2-jwt-secret-change-me-before-production-0123456789";
        private long accessTokenMinutes = 15;
        private long refreshTokenDays = 7;
        private long rememberRefreshTokenDays = 30;
    }

    @Data
    public static class Cookie {
        private boolean secure = false;
        private String sameSite = "Lax";
    }

    @Data
    public static class Storage {
        private String provider = "local";
        private String localDir = "./data/uploads";
        private String s3Bucket = "";
        private String s3Region = "ap-south-1";
        private String s3Endpoint = "";
        private String s3AccessKey = "";
        private String s3SecretKey = "";
    }

    @Data
    public static class Ai {
        private String provider = "auto";
        private String apiKey = "";
        private String baseUrl = "https://api.openai.com/v1";
        private String model = "gpt-4o-mini";
        private int maxOutputTokens = 900;
        private BigDecimal inputCostPerMillion = new BigDecimal("0.15");
        private BigDecimal outputCostPerMillion = new BigDecimal("0.60");
    }

    @Data
    public static class Razorpay {
        private String keyId = "";
        private String keySecret = "";
        private String webhookSecret = "";
    }

    @Data
    public static class Sms {
        private String provider = "dev";
        private String apiKey = "";
        private String apiUrl = "";
    }

    @Data
    public static class Security {
        private int maxFailedLogins = 5;
        private int lockoutMinutes = 15;
        private int loginRequestsPerMinute = 20;
        private int aiRequestsPerHour = 40;
        private int aiGlobalDailyLimit = 5000;
    }
}
