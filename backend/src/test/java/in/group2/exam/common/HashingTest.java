package in.group2.exam.common;

import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;

class HashingTest {

    @Test
    void sha256MatchesKnownVector() {
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", Hashing.sha256("abc"));
        assertNotEquals(Hashing.sha256("abc"), Hashing.sha256("abd"));
    }

    @Test
    void hmacSha256MatchesKnownVector() {
        assertEquals("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
                Hashing.hmacSha256Hex("key", "The quick brown fox jumps over the lazy dog"));
    }

    @Test
    void constantTimeEqualsHandlesNullsAndDifferentValues() {
        assertTrue(Hashing.constantTimeEquals("same", "same"));
        assertFalse(Hashing.constantTimeEquals("same", "diff"));
        assertFalse(Hashing.constantTimeEquals(null, "value"));
        assertFalse(Hashing.constantTimeEquals("value", null));
        assertFalse(Hashing.constantTimeEquals(null, null));
    }

    @Test
    void randomTokensAreUrlSafeAndHaveExpectedSize() {
        String a = Hashing.randomToken(32);
        String b = Hashing.randomToken(32);
        assertNotEquals(a, b);
        assertEquals(32, Base64.getUrlDecoder().decode(a).length);
        assertEquals(43, a.length());
        assertTrue(a.matches("[A-Za-z0-9_-]+"));
    }

    @Test
    void numericCodeHasExactDigits() {
        for (int i = 0; i < 50; i++) {
            assertTrue(Hashing.numericCode(6).matches("\\d{6}"));
        }
    }
}
