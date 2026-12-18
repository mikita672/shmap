package com.mdzvtt.shmap.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app.internal")
public record InternalApiProperties(String audience, String invoker) {
}
