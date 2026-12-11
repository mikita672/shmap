package com.mdzvtt.shmap.auth;

import java.net.MalformedURLException;
import java.net.URI;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.SecurityContext;

@Configuration
@EnableConfigurationProperties(GoogleProperties.class)
public class GoogleAuthConfig {
    private static final String GOOGLE_JWK_SET_URL = "https://www.googleapis.com/oauth2/v3/certs";

    @Bean
    public JWKSource<SecurityContext> googleJwkSource() throws MalformedURLException {
        return JWKSourceBuilder.<SecurityContext>create(URI.create(GOOGLE_JWK_SET_URL).toURL())
                .retrying(true)
                .outageTolerant(true)
                .build();
    }
}
