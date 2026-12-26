package in.group2.exam.auth;

import in.group2.exam.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;

import static in.group2.exam.auth.AuthDtos.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private static final String REFRESH_COOKIE = "group2_rt";

    private final AuthService authService;
    private final AppProperties properties;

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) return forwarded.split(",")[0].trim();
        return request.getRemoteAddr();
    }

    private ResponseCookie cookie(String token, long maxAgeSeconds) {
        return ResponseCookie.from(REFRESH_COOKIE, token)
                .httpOnly(true)
                .secure(properties.getCookie().isSecure())
                .sameSite(properties.getCookie().getSameSite())
                .path("/api/auth")
                .maxAge(maxAgeSeconds)
                .build();
    }

    private ResponseEntity<AuthResponse> toResponse(AuthService.Session session, boolean rememberMe, String userAgent) {
        long cookieAge = rememberMe ? session.refreshMaxAgeSeconds() : -1;
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(session.refreshToken(), cookieAge).toString())
                .body(new AuthResponse(session.accessToken(), "Bearer", session.expiresIn(), UserView.from(session.user()), properties.isDevMode()));
    }

    private ResponseEntity<AuthResponse> toResponse(AuthService.Session session) {
        return toResponse(session, session.rememberMe(), null);
    }

    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        return ResponseEntity.status(201).body(authService.register(request, clientIp(http)));
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<AuthResponse> verifyOtp(@Valid @RequestBody VerifyOtpRequest request, HttpServletRequest http) {
        AuthService.Session session = authService.verifyOtp(request, clientIp(http), http.getHeader("User-Agent"));
        return toResponse(session);
    }

    @PostMapping("/resend-otp")
    public OtpResponse resendOtp(@Valid @RequestBody ResendOtpRequest request) {
        return authService.resendOtp(request);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        AuthService.Session session = authService.login(request, clientIp(http), http.getHeader("User-Agent"));
        return toResponse(session, request.rememberMe(), http.getHeader("User-Agent"));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken, HttpServletRequest http) {
        AuthService.Session session = authService.refresh(refreshToken, clientIp(http), http.getHeader("User-Agent"));
        return toResponse(session);
    }

    @PostMapping("/logout")
    public ResponseEntity<MessageResponse> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie("", 0).toString())
                .body(new MessageResponse("Signed out."));
    }

    @PostMapping("/forgot-password")
    public OtpResponse forgotPassword(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        return authService.forgotPassword(request, clientIp(http));
    }

    @PostMapping("/reset-password")
    public MessageResponse resetPassword(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        return authService.resetPassword(request, clientIp(http));
    }

    @PostMapping("/change-password")
    public ResponseEntity<MessageResponse> changePassword(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody ChangePasswordRequest request) {
        MessageResponse response = authService.changePassword(principal.getId(), request);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie("", 0).toString()).body(response);
    }

    @GetMapping("/me")
    public UserView me(@AuthenticationPrincipal UserPrincipal principal) {
        return authService.me(principal.getId());
    }

    @PutMapping("/me")
    public UserView updateProfile(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody UpdateProfileRequest request) {
        return authService.updateProfile(principal.getId(), request);
    }
}
