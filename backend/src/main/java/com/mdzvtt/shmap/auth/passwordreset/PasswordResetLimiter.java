package com.mdzvtt.shmap.auth.passwordreset;

import com.mdzvtt.shmap.ratelimit.RateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@EnableConfigurationProperties(PasswordResetLimits.class)
public class PasswordResetLimiter {
    private final RateLimiter rateLimiter;
    private final PasswordResetLimits limits;
}
