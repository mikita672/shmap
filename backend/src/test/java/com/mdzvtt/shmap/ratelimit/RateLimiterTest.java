package com.mdzvtt.shmap.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;

import com.mdzvtt.shmap.ratelimit.RateLimiter.Window;

/**
 * The Lua script answers with the wait in milliseconds; the limiter turns it
 * into whole seconds, rounded up.
 */
class RateLimiterTest {

    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    private final RateLimiter limiter = new RateLimiter(redis);
    private final List<Window> windows = List.of(new Window("k", 1, Duration.ofSeconds(2)));

    @SuppressWarnings("unchecked")
    private void redisAnswers(Long waitMillis) {
        when(redis.execute(any(RedisScript.class), anyList(), any(Object[].class))).thenReturn(waitMillis);
    }

    @ParameterizedTest
    @CsvSource({ "1500, 2", "1001, 2", "1000, 1", "999, 1", "1, 1", "0, 0", "-1, 0", "-2, 0" })
    void roundsTheWaitUpToWholeSeconds(long waitMillis, long seconds) {
        redisAnswers(waitMillis);

        assertThat(limiter.acquire(windows)).isEqualTo(seconds);
    }

    @Test
    void noAnswerMeansNoWait() {
        redisAnswers(null);

        assertThat(limiter.acquire(windows)).isZero();
    }
}
