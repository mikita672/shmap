package com.mdzvtt.shmap.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.Date;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

class AuthenticationIT extends IntegrationTest {

    @Value("${application.security.jwt.secret-key}")
    String jwtSecret;

    private ResultActions registerWith(Object body) throws Exception {
        return post(null, "/api/v1/auth/register", body);
    }

    @Nested
    class Register {

        @Test
        void returnsWorkingTokensAndCreatesTheProfile() throws Exception {
            TestUser user = register("Anna", "Kowalska");

            get(user, "/api/v1/users/me")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.username").value(user.username()))
                    .andExpect(jsonPath("$.email").value(user.email()))
                    .andExpect(jsonPath("$.firstName").value("Anna"))
                    .andExpect(jsonPath("$.lastName").value("Kowalska"))
                    .andExpect(jsonPath("$.privateAccount").value(false))
                    .andExpect(jsonPath("$.friendsListHidden").value(false))
                    .andExpect(jsonPath("$.verified").value(false))
                    .andExpect(jsonPath("$.createdAt").isNotEmpty());
            assertThat(user.refreshToken()).isNotEqualTo(user.accessToken());
        }

        @Test
        void lowercasesAndTrimsEmailAndUsernameAndTrimsNames() throws Exception {
            String username = unique("mixed");
            ResultActions result = registerWith(json(
                    "firstname", "  Jan  ",
                    "lastname", "\tNowak ",
                    "username", "  " + username.toUpperCase() + " ",
                    "email", "  " + username.toUpperCase() + "@Test.SHMAP ",
                    "password", PASSWORD)).andExpect(status().isOk());
            String token = read(result, "$.access_token");

            getWithToken(token, "/api/v1/users/me")
                    .andExpect(jsonPath("$.username").value(username))
                    .andExpect(jsonPath("$.email").value(username + "@test.shmap"))
                    .andExpect(jsonPath("$.firstName").value("Jan"))
                    .andExpect(jsonPath("$.lastName").value("Nowak"));
        }

        @Test
        void rejectsAnEmptyBodyWithAnErrorPerField() throws Exception {
            registerWith(json())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.status").value(400))
                    .andExpect(jsonPath("$.path").value("/api/v1/auth/register"))
                    .andExpect(jsonPath("$.fieldErrors.firstname").value("First name is required"))
                    .andExpect(jsonPath("$.fieldErrors.lastname").value("Last name is required"))
                    .andExpect(jsonPath("$.fieldErrors.username").value("Username is required"))
                    .andExpect(jsonPath("$.fieldErrors.email").value("Email is required"))
                    .andExpect(jsonPath("$.fieldErrors.password").value("Password is required"));
        }

        @Test
        void rejectsBlankNamesAfterTrimming() throws Exception {
            String username = unique("blank");
            registerWith(json("firstname", "   ", "lastname", " ", "username", username,
                    "email", username + "@test.shmap", "password", PASSWORD))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.firstname").value("First name is required"))
                    .andExpect(jsonPath("$.fieldErrors.lastname").value("Last name is required"));
        }

        @Test
        void rejectsNamesLongerThanFiftyCharacters() throws Exception {
            String username = unique("long");
            registerWith(json("firstname", "a".repeat(51), "lastname", "b".repeat(50), "username", username,
                    "email", username + "@test.shmap", "password", PASSWORD))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.firstname").value("First name must be at most 50 characters"))
                    .andExpect(jsonPath("$.fieldErrors.lastname").doesNotExist());
        }

        @Test
        void rejectsUsernamesWithForbiddenCharactersOrWrongLength() throws Exception {
            for (String username : new String[] { "ab", "a".repeat(31), "with space", "ąę_polish", "semi;colon" }) {
                registerWith(json("firstname", "A", "lastname", "B", "username", username,
                        "email", unique("e") + "@test.shmap", "password", PASSWORD))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.username").exists());
            }
        }

        @Test
        void acceptsUsernamesWithDotsDashesAndUnderscores() throws Exception {
            String username = unique("a.b-c_");
            registerWith(json("firstname", "A", "lastname", "B", "username", username,
                    "email", username.replace('_', 'x') + "@test.shmap", "password", PASSWORD))
                    .andExpect(status().isOk());
        }

        @Test
        void rejectsInvalidEmails() throws Exception {
            for (String email : new String[] { "not-an-email", "a@", "@b.c",
                    "x".repeat(250) + "@t.pl" }) {
                registerWith(json("firstname", "A", "lastname", "B", "username", unique("m"),
                        "email", email, "password", PASSWORD))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.email").exists());
            }
        }

        @Test
        void enforcesPasswordLengthInCharactersAndUtf8Bytes() throws Exception {
            String tooShort = "seven77";
            String seventyThreeAscii = "a".repeat(73);
            String seventyFourBytes = "ż".repeat(37);
            for (String password : new String[] { tooShort, seventyThreeAscii, seventyFourBytes }) {
                String username = unique("p");
                registerWith(json("firstname", "A", "lastname", "B", "username", username,
                        "email", username + "@test.shmap", "password", password))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.password").exists());
            }

            String username = unique("p");
            registerWith(json("firstname", "A", "lastname", "B", "username", username,
                    "email", username + "@test.shmap", "password", "ż".repeat(36)))
                    .andExpect(status().isOk());
        }

        @Test
        void rejectsADuplicateEmailIgnoringCase() throws Exception {
            TestUser existing = register();

            registerWith(json("firstname", "A", "lastname", "B", "username", unique("dup"),
                    "email", existing.email().toUpperCase(), "password", PASSWORD))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_EXISTS"))
                    .andExpect(jsonPath("$.fieldErrors.email").exists());
        }

        @Test
        void rejectsADuplicateUsernameIgnoringCase() throws Exception {
            TestUser existing = register();

            registerWith(json("firstname", "A", "lastname", "B", "username", existing.username().toUpperCase(),
                    "email", unique("other") + "@test.shmap", "password", PASSWORD))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("USERNAME_ALREADY_EXISTS"))
                    .andExpect(jsonPath("$.fieldErrors.username").exists());
        }

        @Test
        void rejectsMalformedJson() throws Exception {
            registerWith("{\"firstname\": ")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.message").value("Malformed request body"));
        }
    }

    @Nested
    class Authenticate {

        @Test
        void returnsNewTokensForTheRightPassword() throws Exception {
            TestUser user = register();

            TestUser loggedIn = login(user);

            get(loggedIn, "/api/v1/users/me").andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(user.id()));
        }

        @Test
        void acceptsTheEmailInAnyCase() throws Exception {
            TestUser user = register();

            post(null, "/api/v1/auth/authenticate",
                    json("email", "  " + user.email().toUpperCase(), "password", PASSWORD))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.access_token").isNotEmpty());
        }

        @Test
        void revokesTheTokensOfTheEarlierSession() throws Exception {
            TestUser firstSession = register();

            TestUser secondSession = login(firstSession);

            get(firstSession, "/api/v1/users/me").andExpect(status().isUnauthorized());
            get(secondSession, "/api/v1/users/me").andExpect(status().isOk());
        }

        @Test
        void rejectsAWrongPasswordAndAnUnknownEmailTheSameWay() throws Exception {
            TestUser user = register();

            post(null, "/api/v1/auth/authenticate", json("email", user.email(), "password", "Wrong-pass-1"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                    .andExpect(jsonPath("$.message").value("Invalid email or password"));
            post(null, "/api/v1/auth/authenticate", json("email", unique("nobody") + "@test.shmap",
                    "password", PASSWORD))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                    .andExpect(jsonPath("$.message").value("Invalid email or password"));
            get(user, "/api/v1/users/me").andExpect(status().isOk());
        }

        @Test
        void validatesTheBody() throws Exception {
            post(null, "/api/v1/auth/authenticate", json("email", "nope", "password", ""))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.email").exists())
                    .andExpect(jsonPath("$.fieldErrors.password").value("Password is required"));
        }
    }

    @Nested
    class AccessTokens {

        @Test
        void protectedEndpointsNeedAToken() throws Exception {
            get(null, "/api/v1/users/me")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                    .andExpect(jsonPath("$.path").value("/api/v1/users/me"));
        }

        @Test
        void rejectsAMalformedToken() throws Exception {
            getWithToken("not.a.jwt", "/api/v1/users/me")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                    .andExpect(jsonPath("$.message").value("Invalid or expired token"));
        }

        @Test
        void rejectsATokenSignedWithAnotherKey() throws Exception {
            TestUser user = register();
            String forged = Jwts.builder().subject(user.email())
                    .expiration(Date.from(Instant.now().plusSeconds(3600)))
                    .signWith(Keys.hmacShaKeyFor(new byte[48]))
                    .compact();

            getWithToken(forged, "/api/v1/users/me").andExpect(status().isUnauthorized());
        }

        @Test
        void rejectsAnExpiredToken() throws Exception {
            TestUser user = register();
            String expired = Jwts.builder().subject(user.email())
                    .issuedAt(Date.from(Instant.now().minusSeconds(7200)))
                    .expiration(Date.from(Instant.now().minusSeconds(3600)))
                    .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(jwtSecret)))
                    .compact();

            getWithToken(expired, "/api/v1/users/me")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("Invalid or expired token"));
        }

        @Test
        void rejectsAValidlySignedTokenTheServerNeverIssued() throws Exception {
            TestUser user = register();
            String neverStored = Jwts.builder().subject(user.email())
                    .expiration(Date.from(Instant.now().plusSeconds(3600)))
                    .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(jwtSecret)))
                    .compact();

            getWithToken(neverStored, "/api/v1/users/me").andExpect(status().isUnauthorized());
        }

        @Test
        void rejectsTheRefreshTokenAsAnAccessToken() throws Exception {
            TestUser user = register();

            getWithToken(user.refreshToken(), "/api/v1/users/me").andExpect(status().isUnauthorized());
        }

        @Test
        void ignoresAuthorizationHeadersWithoutTheBearerScheme() throws Exception {
            TestUser user = register();

            mvc.perform(MockMvcRequestBuilders.get("/api/v1/users/me").header("Authorization",
                    "Basic " + user.accessToken()))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class RefreshToken {

        private ResultActions refresh(String token) throws Exception {
            return postWithToken(token, "/api/v1/auth/refresh-token");
        }

        @Test
        void issuesNewTokensAndRevokesTheOldOnes() throws Exception {
            TestUser user = register();

            ResultActions result = refresh(user.refreshToken())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.access_token").isNotEmpty())
                    .andExpect(jsonPath("$.refresh_token").isNotEmpty());
            String newAccess = read(result, "$.access_token");
            String newRefresh = read(result, "$.refresh_token");

            assertThat(newAccess).isNotEqualTo(user.accessToken());
            getWithToken(newAccess, "/api/v1/users/me").andExpect(status().isOk());
            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
            refresh(user.refreshToken())
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_REFRESH_TOKEN"));
            refresh(newRefresh).andExpect(status().isOk());
        }

        @Test
        void rejectsAnAccessToken() throws Exception {
            TestUser user = register();

            refresh(user.accessToken())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Provided token is not a refresh token"));
        }

        @Test
        void rejectsAMissingHeaderAndGarbage() throws Exception {
            post(null, "/api/v1/auth/refresh-token", null)
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            refresh("garbage")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_REFRESH_TOKEN"));
        }

        @Test
        void rejectsATokenOfALoggedOutSession() throws Exception {
            TestUser user = register();
            postWithToken(user.accessToken(), "/api/v1/auth/logout").andExpect(status().isOk());

            refresh(user.refreshToken()).andExpect(status().isUnauthorized());
        }
    }

    @Nested
    class Logout {

        @Test
        void revokesTheAccessAndRefreshTokens() throws Exception {
            TestUser user = register();

            postWithToken(user.accessToken(), "/api/v1/auth/logout").andExpect(status().isOk());

            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
            postWithToken(user.refreshToken(), "/api/v1/auth/refresh-token")
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void removesThePushToken() throws Exception {
            TestUser user = register();
            put(user, "/api/v1/push-tokens", json("token", "ExponentPushToken[" + unique("lo") + "]"))
                    .andExpect(status().isNoContent());

            postWithToken(user.accessToken(), "/api/v1/auth/logout").andExpect(status().isOk());

            assertThat(jdbc.queryForObject("select count(*) from push_token where user_id = ?", Long.class,
                    user.id())).isZero();
        }

        @Test
        void withoutATokenDoesNothingAndSucceeds() throws Exception {
            post(null, "/api/v1/auth/logout", null).andExpect(status().isOk());
        }
    }

    @Nested
    class GoogleSignIn {
        private static final String AUDIENCE = "test-client-id.apps.googleusercontent.com";

        private String payload(String email, String givenName, String familyName, String audience,
                boolean emailVerified) {
            return """
                    {"iss":"https://accounts.google.com","aud":"%s","sub":"%s","email":"%s",
                     "email_verified":"%s","given_name":"%s","family_name":"%s","exp":"%d"}
                    """.formatted(audience, unique("sub"), email, emailVerified, givenName, familyName,
                    Instant.now().plusSeconds(3600).getEpochSecond());
        }

        private ResultActions verify(String idToken) throws Exception {
            return post(null, "/api/v1/auth/verify-google", json("idToken", idToken));
        }

        @Test
        void createsAnAccountForANewEmailWithAGeneratedUsername() throws Exception {
            String local = unique("G.Mail+Tag");
            String email = local + "@gmail.com";
            String idToken = unique("idt");
            googleTokenInfo.validToken(idToken, payload(email, "Grace", "Hopper", AUDIENCE, true));

            ResultActions result = verify(idToken).andExpect(status().isOk());
            String token = read(result, "$.access_token");

            getWithToken(token, "/api/v1/users/me")
                    .andExpect(jsonPath("$.email").value(email.toLowerCase()))
                    .andExpect(jsonPath("$.firstName").value("Grace"))
                    .andExpect(jsonPath("$.lastName").value("Hopper"))
                    .andExpect(jsonPath("$.username").value(local.toLowerCase().replace("+", "")));
        }

        @Test
        void logsIntoTheExistingAccountWithTheSameEmail() throws Exception {
            TestUser user = register();
            String idToken = unique("idt");
            googleTokenInfo.validToken(idToken, payload(user.email().toUpperCase(), "X", "Y", AUDIENCE, true));

            String token = read(verify(idToken).andExpect(status().isOk()), "$.access_token");

            getWithToken(token, "/api/v1/users/me").andExpect(jsonPath("$.id").value(user.id()));
            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
        }

        @Test
        void addsANumberWhenTheUsernameIsTaken() throws Exception {
            TestUser existing = register();
            String idToken = unique("idt");
            googleTokenInfo.validToken(idToken,
                    payload(existing.username() + "@googlemail.test", "A", "B", AUDIENCE, true));

            String token = read(verify(idToken).andExpect(status().isOk()), "$.access_token");

            getWithToken(token, "/api/v1/users/me")
                    .andExpect(jsonPath("$.username").value(existing.username() + "1"));
        }

        @Test
        void padsShortLocalParts() throws Exception {
            String idToken = unique("idt");
            String domain = unique("d") + ".test";
            googleTokenInfo.validToken(idToken, payload("x@" + domain, "A", "B", AUDIENCE, true));

            String token = read(verify(idToken).andExpect(status().isOk()), "$.access_token");

            getWithToken(token, "/api/v1/users/me")
                    .andExpect(jsonPath("$.username").value(startsWith("userx")));
        }

        @Test
        void rejectsATokenGoogleDoesNotAccept() throws Exception {
            verify(unique("bad"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_GOOGLE_TOKEN"));
        }

        @Test
        void rejectsATokenForAnotherApp() throws Exception {
            String idToken = unique("idt");
            googleTokenInfo.validToken(idToken,
                    payload(unique("aud") + "@gmail.com", "A", "B", "someone-elses-app", true));

            verify(idToken)
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("INVALID_GOOGLE_TOKEN"))
                    .andExpect(jsonPath("$.message").value(not(containsString("test-client-id"))));
        }

        @Test
        void requiresAnIdToken() throws Exception {
            post(null, "/api/v1/auth/verify-google", json("idToken", "  "))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors.idToken").value("Google ID token is required"));
            post(null, "/api/v1/auth/verify-google", json())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.idToken").value("Google ID token is required"));
        }

        /**
         * Google's backend guide says to trust the email claim only when email_verified
         * is true. A Google account
         * whose email address is not verified must not get into the Shmap account that
         * owns that address. Fails today: SCRUM-150.
         */
        @Test
        void doesNotLogIntoAnExistingAccountWithAnUnverifiedGoogleEmail() throws Exception {
            TestUser victim = register();
            String idToken = unique("idt");
            googleTokenInfo.validToken(idToken, payload(victim.email(), "Mallory", "M", AUDIENCE, false));

            verify(idToken).andExpect(status().isUnauthorized());
        }
    }
}
