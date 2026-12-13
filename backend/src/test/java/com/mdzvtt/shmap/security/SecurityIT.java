package com.mdzvtt.shmap.security;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import javax.crypto.SecretKey;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

class SecurityIT extends IntegrationTest {

    @Value("${application.security.jwt.secret-key}")
    String secret;

    private String signedToken(String subject, long expiresInMillis, SecretKey key) {
        long now = System.currentTimeMillis();
        return Jwts.builder().subject(subject).issuedAt(new Date(now - 1000))
                .expiration(new Date(now + expiresInMillis)).signWith(key).compact();
    }

    private SecretKey appKey() {
        return Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
    }

    @Nested
    class Authentication {

        @Test
        void protectedEndpointsNeedAToken() throws Exception {
            for (String uri : new String[] { "/api/v1/users/me", "/api/v1/friends", "/api/v1/chats", "/api/v1/feed",
                    "/api/v1/blocks", "/api/v1/friend-suggestions" }) {
                get(null, uri)
                        .andExpect(status().isUnauthorized())
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                        .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                        .andExpect(jsonPath("$.status").value(401))
                        .andExpect(jsonPath("$.message").value("Full authentication is required to access this resource"))
                        .andExpect(jsonPath("$.path").value(uri))
                        .andExpect(jsonPath("$.timestamp").isNotEmpty());
            }
        }

        @Test
        void onlyTheBearerSchemeIsAccepted() throws Exception {
            TestUser user = register();

            perform(MockMvcRequestBuilders.get("/api/v1/users/me").header("Authorization", "bearer " + user.accessToken()),
                    null, null).andExpect(status().isUnauthorized());
            perform(MockMvcRequestBuilders.get("/api/v1/users/me").header("Authorization", "Basic dXNlcjpwYXNz"),
                    null, null).andExpect(status().isUnauthorized());
            getWithToken(user.accessToken(), "/api/v1/users/me").andExpect(status().isOk());
        }

        @Test
        void rejectsMalformedForgedAndExpiredTokens() throws Exception {
            TestUser user = register();
            SecretKey otherKey = Keys.hmacShaKeyFor("another-secret-another-secret-another-secret!!"
                    .getBytes(StandardCharsets.UTF_8));

            String[] parts = user.accessToken().split("\\.");
            String tamperedPayload = parts[0] + "." + parts[1].substring(0, parts[1].length() - 2)
                    + (parts[1].charAt(parts[1].length() - 2) == 'A' ? "B" : "A") + parts[1].charAt(parts[1].length() - 1) + "." + parts[2];

            for (String token : new String[] { "garbage", tamperedPayload,
                    signedToken(user.email(), 60_000, otherKey), signedToken(user.email(), -60_000, appKey()) }) {
                getWithToken(token, "/api/v1/users/me")
                        .andExpect(status().isUnauthorized())
                        .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                        .andExpect(jsonPath("$.message").value("Invalid or expired token"));
            }
        }

        @Test
        void aTokenWithTrailingJunkIsNotAStoredTokenAndIsRejected() throws Exception {
            TestUser user = register();

            getWithToken(user.accessToken() + "x", "/api/v1/users/me").andExpect(status().isUnauthorized());
        }

    @Test
        void aValidlySignedTokenThatWasNeverIssuedIsNotEnough() throws Exception {
            TestUser user = register();

            getWithToken(signedToken(user.email(), 60_000, appKey()), "/api/v1/users/me")
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void aTokenForAnUnknownUserIsRejected() throws Exception {
            getWithToken(signedToken(unique("ghost") + "@test.shmap", 60_000, appKey()), "/api/v1/users/me")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("Invalid or expired token"));
        }

        @Test
        void publicEndpointsWorkWithoutAToken() throws Exception {
            TestUser user = register();

            get(null, "/api/v1/public/profiles/{u}", user.username()).andExpect(status().isOk());
            get(null, "/api/v1/users/username-availability?username={u}", unique("free"))
                    .andExpect(status().isOk());
            get(null, "/v3/api-docs").andExpect(status().isOk())
                    .andExpect(jsonPath("$.paths['/api/v1/friends']").exists());
            get(null, "/swagger-ui/index.html").andExpect(status().isOk());
        }
    }

    @Nested
    class ErrorFormat {

        @Test
        void unknownPathsAreNotFoundForSignedInUsers() throws Exception {
            get(register(), "/api/v1/nothing-here")
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                    .andExpect(jsonPath("$.status").value(404))
                    .andExpect(jsonPath("$.path").value("/api/v1/nothing-here"));
        }

        @Test
        void wrongMethodsListTheAllowedOnes() throws Exception {
            delete(register(), "/api/v1/friends")
                    .andExpect(status().isMethodNotAllowed())
                    .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"))
                    .andExpect(jsonPath("$.message").value("Method DELETE is not supported for this endpoint"))
                    .andExpect(header().string("Allow", "GET"));
        }

        @Test
        void wrongContentTypesAreUnsupported() throws Exception {
            TestUser user = register();

            perform(MockMvcRequestBuilders.post("/api/v1/friend-requests").contentType(MediaType.TEXT_PLAIN)
                    .content("receiverId=1"), user, null)
                    .andExpect(status().isUnsupportedMediaType())
                    .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));
        }

        @Test
        void unacceptableResponseTypesAreRejected() throws Exception {
            TestUser user = register();

            perform(MockMvcRequestBuilders.get("/api/v1/friends").accept(MediaType.APPLICATION_XML), user, null)
                    .andExpect(status().isNotAcceptable());
        }

        @Test
        void missingAndMalformedBodiesAreBadRequests() throws Exception {
            TestUser user = register();

            perform(MockMvcRequestBuilders.post("/api/v1/friend-requests").contentType(MediaType.APPLICATION_JSON),
                    user, null)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.message").value("Malformed request body"));
            post(user, "/api/v1/friend-requests", "{\"receiverId\": ")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Malformed request body"));
            post(user, "/api/v1/friend-requests", "[]")
                    .andExpect(status().isBadRequest());
        }

        @Test
        void wrongPathVariableTypesNameTheParameter() throws Exception {
            get(register(), "/api/v1/chats/not-a-number")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors.chatId").value("Invalid value for chatId"));
        }

        @Test
        void errorBodiesNeverContainStackTraces() throws Exception {
            get(register(), "/api/v1/chats/not-a-number")
                    .andExpect(jsonPath("$.trace").doesNotExist())
                    .andExpect(jsonPath("$.exception").doesNotExist());
        }
    }
}
