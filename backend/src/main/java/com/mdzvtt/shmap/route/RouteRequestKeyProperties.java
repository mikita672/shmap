package com.mdzvtt.shmap.route;

import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

@Validated
@ConfigurationProperties("app.route-request-keys")
public record RouteRequestKeyProperties(@NotNull Duration ttl) {
}
