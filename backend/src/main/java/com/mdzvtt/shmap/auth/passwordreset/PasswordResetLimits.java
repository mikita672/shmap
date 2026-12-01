package com.mdzvtt.shmap.auth.passwordreset;

import jakarta.validation.constraints.Positive;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("app.password-reset.limits")
public record PasswordResetLimits(
                @Positive int codesPerEmailMinute,
                @Positive int codesPerEmailHour,
                @Positive int codesPerEmailDay,
                @Positive int codesPerIpHour,
                @Positive int wrongCodesPerEmailDay,
                @Positive int wrongCodesPerIpHour) {
}
