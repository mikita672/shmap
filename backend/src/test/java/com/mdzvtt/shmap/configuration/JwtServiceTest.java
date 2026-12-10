package com.mdzvtt.shmap.configuration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.mdzvtt.shmap.user.User;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.security.SignatureException;

class JwtServiceTest {

    private static final String SECRET = "zYIgxGghA9AxIqezcmq9tYzlP5YgW/P6WBKvL5Ehh716LmMSc7HoRpcynu1Njc87";

    private static JwtService service(String secret, long accessMillis, long refreshMillis) {
        JwtService service = new JwtService();
        ReflectionTestUtils.setField(service, "secretKey", secret);
        ReflectionTestUtils.setField(service, "jwtExpiration", accessMillis);
        ReflectionTestUtils.setField(service, "refreshExpiration", refreshMillis);
        return service;
    }

    private static User user(String email) {
        return User.builder().id(1).email(email).username("anna").password("x").build();
    }

    @Test
    void issuesTokensForTheUsersEmail() {
        JwtService jwt = service(SECRET, 60_000, 120_000);
        User anna = user("anna@test.shmap");

        String token = jwt.generateToken(anna);

        assertThat(jwt.extractUserEmail(token)).isEqualTo("anna@test.shmap");
        assertThat(jwt.isTokenValid(token, anna)).isTrue();
        assertThat(jwt.isTokenValid(token, user("other@test.shmap"))).isFalse();
    }

    @Test
    void everyTokenIsUniqueAndRefreshTokensLiveLonger() {
        JwtService jwt = service(SECRET, 60_000, 3_600_000);
        User anna = user("anna@test.shmap");

        String first = jwt.generateToken(anna);
        String second = jwt.generateToken(anna);
        String refresh = jwt.generateRefreshToken(anna);

        assertThat(first).isNotEqualTo(second);
        java.util.Date refreshExpiry = jwt.extractClaim(refresh, claims -> claims.getExpiration());
        java.util.Date accessExpiry = jwt.extractClaim(first, claims -> claims.getExpiration());
        assertThat(refreshExpiry).isAfter(accessExpiry);
        String id = jwt.extractClaim(first, claims -> claims.getId());
        assertThat(id).isNotBlank();
    }

    @Test
    void keepsExtraClaims() {
        JwtService jwt = service(SECRET, 60_000, 60_000);

        String token = jwt.generateToken(Map.of("role", "tester"), user("a@test.shmap"));

        String role = jwt.extractClaim(token, claims -> claims.get("role", String.class));
        assertThat(role).isEqualTo("tester");
    }

    @Test
    void expiredAndForeignTokensThrow() {
        JwtService jwt = service(SECRET, -1_000, -1_000);
        JwtService other = service("b3RoZXItc2VjcmV0LW90aGVyLXNlY3JldC1vdGhlci1zZWNyZXQtMTIzNA==", 60_000, 60_000);
        User anna = user("anna@test.shmap");

        assertThatThrownBy(() -> jwt.extractUserEmail(jwt.generateToken(anna)))
                .isInstanceOf(ExpiredJwtException.class);
        assertThatThrownBy(() -> service(SECRET, 60_000, 60_000).extractUserEmail(other.generateToken(anna)))
                .isInstanceOf(SignatureException.class);
    }

    @Test
    void refusesSecretsThatAreNotBase64OrTooShort() {
        assertThatThrownBy(() -> service("not base64 !!!", 1, 1).init())
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Base64");
        assertThatThrownBy(() -> service("c2hvcnQ=", 1, 1).init())
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("32 bytes");
        service(SECRET, 1, 1).init();
    }
}
