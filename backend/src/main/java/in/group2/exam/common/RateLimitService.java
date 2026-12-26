package in.group2.exam.common;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Fixed-window rate limiter. Uses Redis when a StringRedisTemplate is available
 * and RATE_LIMIT_REDIS=true, otherwise keeps windows in memory (single instance).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RateLimitService {
    private final ObjectProvider<StringRedisTemplate> redisProvider;

    @org.springframework.beans.factory.annotation.Value("${app.rate-limit-redis:false}")
    private boolean redisEnabled;

    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    private record Window(long count, long resetAt) {
    }

    public boolean tryConsume(String key, int limit, Duration window) {
        if (redisEnabled) {
            try {
                StringRedisTemplate redis = redisProvider.getIfAvailable();
                if (redis != null) {
                    Long count = redis.opsForValue().increment("rl:" + key);
                    if (count != null && count == 1L) {
                        redis.expire("rl:" + key, window);
                    }
                    return count == null || count <= limit;
                }
            } catch (Exception ex) {
                log.warn("Redis rate limiter unavailable, using in-memory fallback: {}", ex.getMessage());
            }
        }
        long now = System.currentTimeMillis();
        Window updated = windows.compute(key, (k, existing) -> {
            if (existing == null || existing.resetAt <= now) {
                return new Window(1, now + window.toMillis());
            }
            return new Window(existing.count + 1, existing.resetAt);
        });
        if (windows.size() > 50_000) {
            windows.entrySet().removeIf(e -> e.getValue().resetAt <= now);
        }
        return updated.count <= limit;
    }

    public void check(String key, int limit, Duration window, String message) {
        if (!tryConsume(key, limit, window)) {
            throw ApiException.tooMany("RATE_LIMITED", message == null ? "Too many requests. Please wait and try again." : message);
        }
    }
}
