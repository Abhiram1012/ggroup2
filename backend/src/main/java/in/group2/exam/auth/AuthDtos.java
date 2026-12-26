package in.group2.exam.auth;

import in.group2.exam.common.Enums.VerificationChannel;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank(message = "Full name is required") @Size(max = 120) String fullName,
            @NotBlank(message = "Email is required") @Email(message = "Enter a valid email") @Size(max = 190) String email,
            @NotBlank(message = "Mobile number is required") @Pattern(regexp = "^(?:\\+91[- ]?)?[6-9][0-9]{9}$", message = "Enter a valid 10-digit Indian mobile number") String phone,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = "Password must be 8 to 72 characters") String password,
            @NotBlank(message = "Please confirm your password") String confirmPassword
    ) {
    }

    public record VerifyOtpRequest(
            @NotBlank(message = "Email or mobile is required") String identifier,
            @NotNull VerificationChannel channel,
            @NotBlank @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit code") String code
    ) {
    }

    public record ResendOtpRequest(
            @NotBlank String identifier,
            @NotNull VerificationChannel channel
    ) {
    }

    public record LoginRequest(
            @NotBlank(message = "Email or mobile is required") String identifier,
            @NotBlank(message = "Password is required") String password,
            boolean rememberMe
    ) {
    }

    public record ForgotPasswordRequest(@NotBlank String identifier) {
    }

    public record ResetPasswordRequest(
            @NotBlank String identifier,
            @NotBlank @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit code") String code,
            @NotBlank @Size(min = 8, max = 72, message = "Password must be 8 to 72 characters") String newPassword,
            @NotBlank String confirmPassword
    ) {
    }

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, max = 72) String newPassword,
            @NotBlank String confirmPassword
    ) {
    }

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Size(max = 60) String displayName,
            @Pattern(regexp = "^(?:\\+91[- ]?)?[6-9][0-9]{9}$") String phone
    ) {
    }

    public record UserView(
            UUID id, String fullName, String displayName, String email, String phone,
            boolean emailVerified, boolean phoneVerified, boolean enabled,
            List<String> roles, List<String> permissions, boolean admin, Instant createdAt
    ) {
        public static UserView from(User user) {
            Set<String> permissions = new LinkedHashSet<>();
            List<String> roles = user.getRoles().stream().map(Role::getName).sorted().toList();
            user.getRoles().forEach(role -> role.getPermissions().forEach(p -> permissions.add(p.getName())));
            return new UserView(user.getId(), user.getFullName(), user.getDisplayName(), user.getEmail(), user.getPhone(),
                    user.isEmailVerified(), user.isPhoneVerified(), user.isEnabled(), roles,
                    permissions.stream().sorted().toList(), user.isAdmin(), user.getCreatedAt());
        }
    }

    public record AuthResponse(
            String accessToken, String tokenType, long expiresIn, UserView user, boolean devMode
    ) {
    }

    public record RegisterResponse(
            String message, String email, String phone, String devOtpEmail, String devOtpSms, boolean devMode
    ) {
    }

    public record OtpResponse(String message, String devCode, boolean devMode) {
    }

    public record MessageResponse(String message) {
    }
}
