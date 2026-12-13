package com.mdzvtt.shmap.auth.passwordreset;

import com.mdzvtt.shmap.exception.InvalidOtpException;
import com.mdzvtt.shmap.exception.PasswordResetLimitException;
import com.mdzvtt.shmap.ratelimit.RateLimiter;
import com.mdzvtt.shmap.ratelimit.RateLimiter.Window;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;

@Component
@RequiredArgsConstructor
@EnableConfigurationProperties(PasswordResetLimits.class)
public class PasswordResetLimiter {
    private static final String CODE_PREFIX = "auth:reset:code:";
    private static final String WRONG_PREFIX = "auth:reset:wrong:";

    private final RateLimiter rateLimiter;
    private final PasswordResetLimits limits;

    public void countCodeRequest(String email, String ip) {
        String emailKey = CODE_PREFIX + "email:" + RateLimiter.hash(email);
        String ipKey = CODE_PREFIX + "ip:" + RateLimiter.hash(ip);
        long waitSeconds = rateLimiter.acquire(List.of(
                new Window(emailKey + ":1m", limits.codesPerEmailMinute(), Duration.ofMinutes(1)),
                new Window(emailKey + ":1h", limits.codesPerEmailHour(), Duration.ofHours(1)),
                new Window(emailKey + ":1d", limits.codesPerEmailDay(), Duration.ofDays(1)),
                new Window(ipKey + ":1h", limits.codesPerIpHour(), Duration.ofHours(1))));
        if (waitSeconds > 0) {
            throw PasswordResetLimitException.codeRequests(waitSeconds);
        }
    }

    public <T> T limitWrongCodes(String ip, Supplier<T> attempt) {
        List<Window> windows = wrongCodeWindows(ip);
        long waitSeconds = rateLimiter.acquire(windows);
        if (waitSeconds > 0) {
            throw PasswordResetLimitException.wrongCodes(waitSeconds);
        }
        boolean wrongCode = false;
        try {
            return attempt.get();
        } catch (InvalidOtpException e) {
            wrongCode = true;
            throw e;
        } finally {
            if (!wrongCode) {
                rateLimiter.release(windows);
            }
        }
    }

    private List<Window> wrongCodeWindows(String ip) {
        return List.of(
                new Window(WRONG_PREFIX + "ip:" + RateLimiter.hash(ip) + ":1h",
                        limits.wrongCodesPerIpHour(), Duration.ofHours(1)));
    }
}
