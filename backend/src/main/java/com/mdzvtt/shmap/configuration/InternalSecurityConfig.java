package com.mdzvtt.shmap.configuration;

import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtAudienceValidator;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;

import java.util.List;

@Configuration
@EnableConfigurationProperties(InternalApiProperties.class)
public class InternalSecurityConfig {
        private static final String GOOGLE_ISSUER = "https://accounts.google.com";

        @Bean
        @Order(1)
        public SecurityFilterChain internalSecurityFilterChain(HttpSecurity http,
                        JWKSource<SecurityContext> googleJwkSource, InternalApiProperties properties) throws Exception {
                JwtDecoder schedulerTokens = schedulerTokenDecoder(googleJwkSource, properties);
                http
                                .securityMatcher("/internal/**")
                                .csrf(csrf -> csrf.disable())
                                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                                .sessionManagement(session -> session
                                                .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.decoder(schedulerTokens)));
                return http.build();
        }

        private static JwtDecoder schedulerTokenDecoder(JWKSource<SecurityContext> googleJwkSource,
                        InternalApiProperties properties) {
                NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSource(googleJwkSource)
                                .jwsAlgorithm(SignatureAlgorithm.RS256)
                                .build();
                decoder.setJwtValidator(JwtValidators.createDefaultWithValidators(List.of(
                                new JwtIssuerValidator(GOOGLE_ISSUER),
                                new JwtAudienceValidator(properties.audience()),
                                new JwtClaimValidator<Boolean>("email_verified", Boolean.TRUE::equals),
                                new JwtClaimValidator<String>("email", properties.invoker()::equals))));
                return decoder;
        }
}
