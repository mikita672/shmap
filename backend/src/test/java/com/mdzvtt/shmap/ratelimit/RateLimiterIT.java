package com.mdzvtt.shmap.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.mdzvtt.shmap.ratelimit.RateLimiter.Window;
import com.mdzvtt.shmap.support.IntegrationTest;

class RateLimiterIT extends IntegrationTest {

    @Autowired
    RateLimiter limiter;

    private String key() {
        return unique("test:rl:");
    }

    @Test
    void allowsUpToTheLimitThenReportsTheWaitInWholeSeconds() {
        Window window = new Window(key(), 2, Duration.ofSeconds(30));

        assertThat(limiter.acquire(List.of(window))).isZero();
        assertThat(limiter.acquire(List.of(window))).isZero();
        long wait = limiter.acquire(List.of(window));

        assertThat(wait).isBetween(1L, 30L);
        assertThat(redis.opsForValue().get(window.key())).isEqualTo("2");
        assertThat(redis.getExpire(window.key())).isBetween(1L, 30L);
    }

    @Test
    void roundsAPartialSecondUp() {
        Window window = new Window(key(), 1, Duration.ofMillis(1500));
        limiter.acquire(List.of(window));

        assertThat(limiter.acquire(List.of(window))).isEqualTo(2);
    }

    @Test
    void countsNothingWhenAnyWindowIsFull() {
        Window full = new Window(key(), 1, Duration.ofMinutes(1));
        Window roomy = new Window(key(), 10, Duration.ofMinutes(1));
        limiter.acquire(List.of(full));

        assertThat(limiter.acquire(List.of(roomy, full))).isPositive();

        assertThat(redis.opsForValue().get(roomy.key())).isNull();
        assertThat(redis.opsForValue().get(full.key())).isEqualTo("1");
    }

    @Test
    void reportsTheLongestWaitOfTheFullWindows() {
        Window shortWindow = new Window(key(), 1, Duration.ofSeconds(5));
        Window longWindow = new Window(key(), 1, Duration.ofHours(1));
        limiter.acquire(List.of(shortWindow, longWindow));

        assertThat(limiter.acquire(List.of(shortWindow, longWindow))).isGreaterThan(3500);
    }

    @Test
    void keepsTheFirstExpiryWhenCountingAgain() throws InterruptedException {
        Window window = new Window(key(), 5, Duration.ofSeconds(3));
        limiter.acquire(List.of(window));
        Thread.sleep(1100);

        limiter.acquire(List.of(window));

        assertThat(redis.getExpire(window.key())).isLessThanOrEqualTo(2);
    }

    @Test
    void releaseGivesBackOneUseAndIgnoresMissingKeys() {
        Window window = new Window(key(), 1, Duration.ofMinutes(1));
        Window missing = new Window(key(), 1, Duration.ofMinutes(1));
        limiter.acquire(List.of(window));

        limiter.release(List.of(window, missing));

        assertThat(redis.opsForValue().get(window.key())).isEqualTo("0");
        assertThat(redis.hasKey(missing.key())).isFalse();
        assertThat(limiter.acquire(List.of(window))).isZero();
    }

    @Test
    void hashesWithSha256Hex() {
        assertThat(RateLimiter.hash("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
