package com.mdzvtt.shmap.token;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class TokenCleanupIT extends IntegrationTest {

    @Autowired
    TokenCleanupJob job;

    private long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    @Test
    void deletesRevokedAndExpiredTokensAndKeepsActiveOnes() throws Exception {
        TestUser old = register();
        TestUser current = login(old);
        jdbc.update("update token set expires_at = ? where token = ?",
                Timestamp.from(Instant.now().minus(1, ChronoUnit.MINUTES)), current.refreshToken());

        job.deleteRevokedAndExpired();

        assertThat(count("select count(*) from token where token in (?, ?)", old.accessToken(), old.refreshToken()))
                .isZero();
        assertThat(count("select count(*) from token where token = ?", current.refreshToken())).isZero();
        assertThat(count("select count(*) from token where token = ?", current.accessToken())).isEqualTo(1);
        getWithToken(current.accessToken(), "/api/v1/users/me").andExpect(status().isOk());
    }

    @Test
    void storesWhenEachTokenExpires() throws Exception {
        TestUser user = register();

        Instant access = jdbc.queryForObject("select expires_at from token where token = ?", Timestamp.class,
                user.accessToken()).toInstant();
        Instant refresh = jdbc.queryForObject("select expires_at from token where token = ?", Timestamp.class,
                user.refreshToken()).toInstant();

        assertThat(access).isBetween(Instant.now().plus(23, ChronoUnit.HOURS), Instant.now().plus(25, ChronoUnit.HOURS));
        assertThat(refresh).isBetween(Instant.now().plus(6, ChronoUnit.DAYS), Instant.now().plus(8, ChronoUnit.DAYS));
    }
}
