package in.group2.exam.auth;

import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.VerificationChannel;
import in.group2.exam.common.Enums.VerificationPurpose;
import in.group2.exam.common.Hashing;
import in.group2.exam.common.RateLimitService;
import in.group2.exam.config.AppProperties;
import in.group2.exam.notification.MessagingService;
import in.group2.exam.notification.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static in.group2.exam.auth.AuthDtos.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final VerificationCodeRepository verificationCodeRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AppProperties properties;
    private final RateLimitService rateLimitService;
    private final MessagingService messagingService;
    private final NotificationService notificationService;

    public record Session(String accessToken, long expiresIn, User user, String refreshToken, long refreshMaxAgeSeconds, boolean rememberMe, String devOtpEmail, String devOtpSms) {
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static String normalizePhone(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) digits = digits.substring(2);
        return digits;
    }

    private User findByIdentifier(String identifier) {
        if (identifier == null) return null;
        String trimmed = identifier.trim();
        if (trimmed.contains("@")) return userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(trimmed.toLowerCase()).orElse(null);
        return userRepository.findByPhoneAndDeletedAtIsNull(normalizePhone(trimmed)).orElse(null);
    }

    private String codeHash(UUID userId, VerificationPurpose purpose, String code) {
        return Hashing.sha256(userId + ":" + purpose.name() + ":" + code);
    }

    private String issueCode(User user, VerificationChannel channel, VerificationPurpose purpose) {
        String code = Hashing.numericCode(6);
        VerificationCode entity = new VerificationCode();
        entity.setUserId(user.getId());
        entity.setChannel(channel);
        entity.setPurpose(purpose);
        entity.setCodeHash(codeHash(user.getId(), purpose, code));
        entity.setExpiresAt(Instant.now().plus(Duration.ofMinutes(10)));
        verificationCodeRepository.save(entity);
        if (purpose == VerificationPurpose.PASSWORD_RESET) {
            if (channel == VerificationChannel.EMAIL) {
                messagingService.sendEmail(user.getEmail(), "Reset your Group2 password", "Your password reset code is " + code + ". It expires in 10 minutes. If you did not request this, ignore this email.");
            } else {
                messagingService.sendSms(user.getPhone(), "Group2 password reset code: " + code + ". Valid for 10 minutes.");
            }
        } else {
            if (channel == VerificationChannel.EMAIL) {
                messagingService.sendEmail(user.getEmail(), "Verify your Group2 account", "Your verification code is " + code + ". It expires in 10 minutes.");
            } else {
                messagingService.sendSms(user.getPhone(), "Group2 verification code: " + code + ". Valid for 10 minutes.");
            }
        }
        return code;
    }

    private String buildDisplayName(String fullName) {
        String[] parts = fullName.trim().split("\\s+");
        if (parts.length == 1) return parts[0];
        return parts[0] + " " + parts[parts.length - 1].substring(0, 1).toUpperCase() + ".";
    }

    @Transactional
    public RegisterResponse register(RegisterRequest request, String ip) {
        rateLimitService.check("register:" + ip, 10, Duration.ofHours(1), "Too many registration attempts. Please try again later.");
        if (!request.password().equals(request.confirmPassword())) {
            throw ApiException.badRequest("PASSWORD_MISMATCH", "Password and confirm password do not match.");
        }
        String email = normalizeEmail(request.email());
        String phone = normalizePhone(request.phone());
        if (!phone.matches("[6-9]\\d{9}")) {
            throw ApiException.badRequest("INVALID_PHONE", "Enter a valid 10-digit Indian mobile number.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("EMAIL_IN_USE", "An account already uses this email. Try signing in instead.");
        }
        if (userRepository.existsByPhone(phone)) {
            throw ApiException.conflict("PHONE_IN_USE", "An account already uses this mobile number. Try signing in instead.");
        }
        Role student = roleRepository.findByName("STUDENT").orElseThrow(() -> new IllegalStateException("STUDENT role is missing"));
        User user = new User();
        user.setFullName(request.fullName().trim().replaceAll("\\s+", " "));
        user.setDisplayName(buildDisplayName(request.fullName()));
        user.setEmail(email);
        user.setPhone(phone);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.getRoles().add(student);
        userRepository.save(user);

        String emailCode = issueCode(user, VerificationChannel.EMAIL, VerificationPurpose.REGISTRATION);
        String smsCode = issueCode(user, VerificationChannel.SMS, VerificationPurpose.REGISTRATION);
        String devEmail = properties.isDevMode() ? emailCode : null;
        String devSms = properties.isDevMode() ? smsCode : null;
        String message = "Account created. Enter the 6-digit code we sent to your email or mobile to activate it.";
        return new RegisterResponse(message, email, phone, devEmail, devSms, properties.isDevMode());
    }

    @Transactional
    public Session verifyOtp(VerifyOtpRequest request, String ip, String userAgent) {
        rateLimitService.check("verify-otp:" + ip, 30, Duration.ofMinutes(15), "Too many verification attempts. Please wait and try again.");
        User user = findByIdentifier(request.identifier());
        if (user == null) throw ApiException.badRequest("INVALID_OTP", "The verification code is invalid or has expired.");
        VerificationCode entity = verificationCodeRepository
                .findTopByUserIdAndPurposeAndChannelOrderByCreatedAtDesc(user.getId(), VerificationPurpose.REGISTRATION, request.channel())
                .orElseThrow(() -> ApiException.badRequest("INVALID_OTP", "The verification code is invalid or has expired."));
        checkAndConsume(user, entity, request.code());
        if (request.channel() == VerificationChannel.EMAIL) user.setEmailVerified(true);
        else user.setPhoneVerified(true);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);

        notificationService.createAndEmail(user.getId(), "Welcome to Group2", "Your account is active. Explore courses and start your first mock test.", "ACCOUNT", "/app/courses", true);
        return issueSession(user, false, ip, userAgent, null, null);
    }

    private void checkAndConsume(User user, VerificationCode entity, String code) {
        if (entity.getConsumedAt() != null || entity.getExpiresAt().isBefore(Instant.now())) {
            throw ApiException.badRequest("OTP_EXPIRED", "This code has expired. Request a new code.");
        }
        if (entity.getAttempts() >= 5) {
            throw ApiException.tooMany("OTP_ATTEMPTS_EXCEEDED", "Too many incorrect attempts. Request a new code.");
        }
        String expected = codeHash(entity.getUserId(), entity.getPurpose(), code);
        if (!Hashing.constantTimeEquals(expected, entity.getCodeHash())) {
            entity.setAttempts(entity.getAttempts() + 1);
            verificationCodeRepository.save(entity);
            throw ApiException.badRequest("INVALID_OTP", "The verification code is not correct.");
        }
        entity.setConsumedAt(Instant.now());
        verificationCodeRepository.save(entity);
    }

    @Transactional
    public OtpResponse resendOtp(ResendOtpRequest request) {
        User user = findByIdentifier(request.identifier());
        if (user == null) throw ApiException.badRequest("ACCOUNT_NOT_FOUND", "We could not find an account for that email or mobile.");
        rateLimitService.check("resend-otp:" + user.getId() + ":" + request.channel(), 3, Duration.ofMinutes(10), "You can request a new code after a few minutes.");
        boolean verified = request.channel() == VerificationChannel.EMAIL ? user.isEmailVerified() : user.isPhoneVerified();
        if (verified) throw ApiException.badRequest("ALREADY_VERIFIED", "This contact is already verified. You can sign in.");
        String code = issueCode(user, request.channel(), VerificationPurpose.REGISTRATION);
        return new OtpResponse("A new code has been sent.", properties.isDevMode() ? code : null, properties.isDevMode());
    }

    @Transactional
    public Session login(LoginRequest request, String ip, String userAgent) {
        rateLimitService.check("login-ip:" + ip, properties.getSecurity().getLoginRequestsPerMinute(), Duration.ofMinutes(1), "Too many sign-in attempts from this network. Please wait a minute.");
        String identKey = request.identifier().trim().toLowerCase();
        rateLimitService.check("login-id:" + identKey, 10, Duration.ofMinutes(1), "Too many sign-in attempts. Please wait a minute.");
        User user = findByIdentifier(request.identifier());
        if (user == null) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "The email/mobile or password is incorrect.");
        }
        Instant now = Instant.now();
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            throw new ApiException(HttpStatus.LOCKED, "ACCOUNT_LOCKED", "Too many failed attempts. This account is locked for " + properties.getSecurity().getLockoutMinutes() + " minutes.");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            int failures = user.getFailedLoginAttempts() + 1;
            if (failures >= properties.getSecurity().getMaxFailedLogins()) {
                user.setFailedLoginAttempts(0);
                user.setLockedUntil(now.plus(Duration.ofMinutes(properties.getSecurity().getLockoutMinutes())));
                userRepository.save(user);
                log.warn("Account locked after failed logins: userId={}", user.getId());
                throw new ApiException(HttpStatus.LOCKED, "ACCOUNT_LOCKED", "Too many failed attempts. This account is locked for " + properties.getSecurity().getLockoutMinutes() + " minutes.");
            }
            user.setFailedLoginAttempts(failures);
            userRepository.save(user);
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "The email/mobile or password is incorrect.");
        }
        if (!user.isEnabled()) {
            throw ApiException.forbidden("ACCOUNT_DISABLED", "This account has been disabled. Please contact support.");
        }
        if (!user.isEmailVerified() && !user.isPhoneVerified()) {
            throw ApiException.forbidden("ACCOUNT_NOT_VERIFIED", "Verify your email or mobile number before signing in.");
        }
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.setLastLoginAt(now);
        user.setUpdatedAt(now);
        userRepository.save(user);
        return issueSession(user, request.rememberMe(), ip, userAgent, null, null);
    }

    private Session issueSession(User user, boolean rememberMe, String ip, String userAgent, String devEmail, String devSms) {
        String rawRefresh = Hashing.randomToken(48);
        RefreshToken token = new RefreshToken();
        token.setUserId(user.getId());
        token.setTokenHash(Hashing.sha256(rawRefresh));
        token.setRememberMe(rememberMe);
        token.setExpiresAt(Instant.now().plusSeconds(jwtService.getRefreshSeconds(rememberMe)));
        token.setIpAddress(ip);
        token.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 250)));
        refreshTokenRepository.save(token);
        String access = jwtService.generateAccessToken(user);
        return new Session(access, jwtService.getAccessSeconds(), user, rawRefresh, jwtService.getRefreshSeconds(rememberMe), rememberMe, devEmail, devSms);
    }

    @Transactional
    public Session refresh(String rawRefresh, String ip, String userAgent) {
        if (rawRefresh == null || rawRefresh.isBlank()) {
            throw ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
        }
        String hash = Hashing.sha256(rawRefresh);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash).orElseThrow(() ->
                ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again."));
        Instant now = Instant.now();
        if (existing.getRevokedAt() != null) {
            // Reuse of a rotated token: treat as theft and sign the user out everywhere.
            refreshTokenRepository.revokeAllForUser(existing.getUserId(), now);
            userRepository.findByIdAndDeletedAtIsNull(existing.getUserId()).ifPresent(u -> {
                u.setTokenVersion(u.getTokenVersion() + 1);
                userRepository.save(u);
            });
            throw ApiException.unauthorized("SESSION_REVOKED", "Your session is no longer valid. Please sign in again.");
        }
        if (existing.getExpiresAt().isBefore(now)) {
            throw ApiException.unauthorized("REFRESH_TOKEN_EXPIRED", "Your session has expired. Please sign in again.");
        }
        User user = userRepository.findByIdAndDeletedAtIsNull(existing.getUserId()).orElseThrow(() ->
                ApiException.unauthorized("INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again."));
        if (!user.isEnabled() || (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now))) {
            throw ApiException.unauthorized("ACCOUNT_UNAVAILABLE", "This account is not available. Please contact support.");
        }
        String newRaw = Hashing.randomToken(48);
        String newHash = Hashing.sha256(newRaw);
        existing.setRevokedAt(now);
        existing.setReplacedByHash(newHash);
        refreshTokenRepository.save(existing);
        RefreshToken rotated = new RefreshToken();
        rotated.setUserId(user.getId());
        rotated.setTokenHash(newHash);
        rotated.setRememberMe(existing.isRememberMe());
        rotated.setExpiresAt(now.plusSeconds(jwtService.getRefreshSeconds(existing.isRememberMe())));
        rotated.setIpAddress(ip);
        rotated.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(userAgent.length(), 250)));
        refreshTokenRepository.save(rotated);
        String access = jwtService.generateAccessToken(user);
        return new Session(access, jwtService.getAccessSeconds(), user, newRaw, jwtService.getRefreshSeconds(existing.isRememberMe()), existing.isRememberMe(), null, null);
    }

    @Transactional
    public void logout(String rawRefresh) {
        if (rawRefresh == null || rawRefresh.isBlank()) return;
        refreshTokenRepository.findByTokenHash(Hashing.sha256(rawRefresh)).ifPresent(token -> {
            if (token.getRevokedAt() == null) {
                token.setRevokedAt(Instant.now());
                refreshTokenRepository.save(token);
            }
        });
    }

    @Transactional
    public OtpResponse forgotPassword(ForgotPasswordRequest request, String ip) {
        rateLimitService.check("forgot-ip:" + ip, 10, Duration.ofHours(1), "Too many reset requests. Please try again later.");
        String message = "If an account matches that email or mobile, we have sent a 6-digit reset code.";
        User user = findByIdentifier(request.identifier());
        if (user == null) return new OtpResponse(message, null, properties.isDevMode());
        rateLimitService.check("forgot-user:" + user.getId(), 3, Duration.ofMinutes(15), "A reset code was requested recently. Please wait before requesting another.");
        VerificationChannel channel = request.identifier().contains("@") ? VerificationChannel.EMAIL : VerificationChannel.SMS;
        String code = issueCode(user, channel, VerificationPurpose.PASSWORD_RESET);
        return new OtpResponse(message, properties.isDevMode() ? code : null, properties.isDevMode());
    }

    @Transactional
    public MessageResponse resetPassword(ResetPasswordRequest request, String ip) {
        rateLimitService.check("reset-ip:" + ip, 20, Duration.ofMinutes(15), "Too many attempts. Please wait and try again.");
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw ApiException.badRequest("PASSWORD_MISMATCH", "New password and confirm password do not match.");
        }
        User user = findByIdentifier(request.identifier());
        if (user == null) throw ApiException.badRequest("INVALID_OTP", "The reset code is invalid or has expired.");
        VerificationCode entity = verificationCodeRepository.findTopByUserIdAndPurposeOrderByCreatedAtDesc(user.getId(), VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> ApiException.badRequest("INVALID_OTP", "The reset code is invalid or has expired."));
        checkAndConsume(user, entity, request.code());
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        if (entity.getChannel() == VerificationChannel.EMAIL) user.setEmailVerified(true);
        else user.setPhoneVerified(true);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(user.getId(), Instant.now());
        notificationService.createAndEmail(user.getId(), "Your password was changed", "Your Group2 password was reset successfully. All other sessions have been signed out. If this was not you, contact support immediately.", "SECURITY", "/app", true);
        return new MessageResponse("Password reset successfully. You can now sign in with your new password.");
    }

    @Transactional
    public MessageResponse changePassword(UUID userId, ChangePasswordRequest request) {
        User user = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("WRONG_PASSWORD", "Your current password is not correct.");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw ApiException.badRequest("PASSWORD_MISMATCH", "New password and confirm password do not match.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(userId, Instant.now());
        notificationService.createAndEmail(userId, "Your password was changed", "Your Group2 password was changed and other sessions were signed out.", "SECURITY", "/app", true);
        return new MessageResponse("Password changed. Please sign in again.");
    }

    @Transactional
    public UserView updateProfile(UUID userId, UpdateProfileRequest request) {
        User user = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        user.setFullName(request.fullName().trim().replaceAll("\\s+", " "));
        user.setDisplayName(request.displayName().trim());
        if (request.phone() != null && !request.phone().isBlank()) {
            String phone = normalizePhone(request.phone());
            Optional<User> existing = userRepository.findByPhone(phone);
            if (existing.isPresent() && !existing.get().getId().equals(userId)) {
                throw ApiException.conflict("PHONE_IN_USE", "Another account uses this mobile number.");
            }
            if (!phone.equals(user.getPhone())) {
                user.setPhone(phone);
                user.setPhoneVerified(false);
            }
        }
        user.setUpdatedAt(Instant.now());
        return UserView.from(userRepository.save(user));
    }

    public UserView me(UUID userId) {
        User user = userRepository.findByIdAndDeletedAtIsNull(userId).orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found."));
        return UserView.from(user);
    }
}
