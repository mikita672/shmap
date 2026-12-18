package com.mdzvtt.shmap.push;

import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

@Validated
@ConfigurationProperties("push.receipts")
public record PushReceiptProperties(@NotNull Duration checkAfter, @NotNull Duration keepFor) {
}
