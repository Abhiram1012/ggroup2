package in.group2.exam.auth;

import in.group2.exam.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {
    private final SecretKey key;
    private final long accessMinutes;
    private final long refreshDays;
    private final long rememberRefreshDays;

    public JwtService(AppProperties properties) {
        String secret = properties.getJwt().getSecret();
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET must be at least 32 bytes long");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.accessMinutes = properties.getJwt().getAccessTokenMinutes();
        this.refreshDays = properties.getJwt().getRefreshTokenDays();
        this.rememberRefreshDays = properties.getJwt().getRememberRefreshTokenDays();
    }

    public String generateAccessToken(User user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getId().toString())
                .claim("email", user.getEmail())
                .claim("ver", user.getTokenVersion())
                .claim("roles", user.getRoles().stream().map(Role::getName).sorted().toList())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(accessMinutes * 60)))
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }

    public UUID extractUserId(String token) {
        return UUID.fromString(parse(token).getSubject());
    }

    public long getAccessSeconds() {
        return accessMinutes * 60;
    }

    public long getRefreshSeconds(boolean rememberMe) {
        return (rememberMe ? rememberRefreshDays : refreshDays) * 24 * 60 * 60;
    }
}
