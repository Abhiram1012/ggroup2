package in.group2.exam.auth;

import in.group2.exam.config.AppProperties;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private AppProperties properties(String secret) {
        AppProperties props = new AppProperties();
        props.getJwt().setSecret(secret);
        return props;
    }

    private User userWithRole(String roleName) {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("student@group2.in");
        user.setTokenVersion(3);
        Role role = new Role();
        role.setName(roleName);
        user.setRoles(Set.of(role));
        return user;
    }

    @Test
    void accessTokenCarriesUserIdEmailRolesAndTokenVersion() {
        JwtService jwt = new JwtService(properties("unit-test-secret-key-that-is-at-least-32-bytes-long-123456"));
        User user = userWithRole("STUDENT");

        String token = jwt.generateAccessToken(user);
        Claims claims = jwt.parse(token);

        assertEquals(user.getId().toString(), claims.getSubject());
        assertEquals(user.getId(), jwt.extractUserId(token));
        assertEquals("student@group2.in", claims.get("email", String.class));
        assertEquals(3, ((Number) claims.get("ver")).intValue());
        assertEquals(List.of("STUDENT"), claims.get("roles", List.class));
        assertTrue(claims.getExpiration().after(claims.getIssuedAt()));
    }

    @Test
    void tokenLifetimeHelpersFollowConfiguration() {
        AppProperties props = properties("unit-test-secret-key-that-is-at-least-32-bytes-long-123456");
        props.getJwt().setAccessTokenMinutes(15);
        props.getJwt().setRefreshTokenDays(7);
        props.getJwt().setRememberRefreshTokenDays(30);
        JwtService jwt = new JwtService(props);

        assertEquals(900L, jwt.getAccessSeconds());
        assertEquals(7L * 24 * 60 * 60, jwt.getRefreshSeconds(false));
        assertEquals(30L * 24 * 60 * 60, jwt.getRefreshSeconds(true));
    }

    @Test
    void rejectsWeakSecrets() {
        assertThrows(IllegalStateException.class, () -> new JwtService(properties("too-short")));
        assertThrows(IllegalStateException.class, () -> new JwtService(properties(null)));
    }

    @Test
    void rejectsTamperedTokens() {
        JwtService jwt = new JwtService(properties("unit-test-secret-key-that-is-at-least-32-bytes-long-123456"));
        String token = jwt.generateAccessToken(userWithRole("STUDENT"));
        String tampered = token.substring(0, token.length() - 3) + (token.endsWith("abc") ? "xyz" : "abc");
        assertThrows(RuntimeException.class, () -> jwt.parse(tampered));

        JwtService other = new JwtService(properties("another-unit-test-secret-key-that-is-at-least-32-bytes-999"));
        assertThrows(RuntimeException.class, () -> other.parse(token));
    }
}
