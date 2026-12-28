package com.mdzvtt.shmap.auth;

import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtAudienceValidator;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import com.mdzvtt.shmap.exception.GoogleAuthException;
import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserNames;
import com.mdzvtt.shmap.validation.ControlCharacters;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;

import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
public class GoogleIdTokens {
    private static final Set<String> GOOGLE_ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");
    private static final String INVALID_TOKEN_MESSAGE = "Invalid Google authentication token";
    private static final String UNVERIFIED_EMAIL_MESSAGE = "Google hasn't verified this email address";

    private final NimbusJwtDecoder decoder;

    public GoogleIdTokens(JWKSource<SecurityContext> googleJwkSource, GoogleProperties googleProperties) {
        this.decoder = NimbusJwtDecoder.withJwkSource(googleJwkSource)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();
        this.decoder.setJwtValidator(JwtValidators.createDefaultWithValidators(List.of(
                new JwtClaimValidator<String>(JwtClaimNames.ISS, GOOGLE_ISSUERS::contains),
                new JwtAudienceValidator(googleProperties.clientId()))));
    }

    public GoogleIdentity verify(String idToken) {
        Jwt jwt = decode(idToken);
        requireVerifiedEmail(jwt);
        return toIdentity(jwt);
    }

    private Jwt decode(String idToken) {
        try {
            return decoder.decode(idToken);
        } catch (BadJwtException e) {
            log.warn("Google ID token rejected: {}", e.getMessage());
            throw GoogleAuthException.invalidToken(INVALID_TOKEN_MESSAGE);
        } catch (JwtException e) {
            log.warn("Google signing keys are unavailable", e);
            throw GoogleAuthException.unavailable();
        }
    }

    private void requireVerifiedEmail(Jwt jwt) {
        if (!StringUtils.hasText(jwt.getClaimAsString("email"))) {
            log.warn("Google ID token has no email");
            throw GoogleAuthException.invalidToken(INVALID_TOKEN_MESSAGE);
        }
        if (!Boolean.TRUE.equals(jwt.getClaim("email_verified"))) {
            log.warn("Google ID token has an unverified email");
            throw GoogleAuthException.invalidToken(UNVERIFIED_EMAIL_MESSAGE);
        }
    }

    private GoogleIdentity toIdentity(Jwt jwt) {
        String email = UserIdentifiers.normalizeEmail(jwt.getClaimAsString("email"));
        String firstName = nameClaim(jwt, "given_name");
        String lastName = nameClaim(jwt, "family_name");

        if (firstName.isEmpty()) {
            String[] parts = nameClaim(jwt, "name").split(" ", 2);
            firstName = parts[0];
            lastName = parts.length > 1 ? parts[1] : "";
        }

        return new GoogleIdentity(email, UserNames.stripAndCap(firstName), UserNames.stripAndCap(lastName));
    }

    private String nameClaim(Jwt jwt, String claim) {
        return Objects.requireNonNullElse(ControlCharacters.cleanLineToNull(jwt.getClaimAsString(claim)), "");
    }
}
