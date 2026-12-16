package com.mdzvtt.shmap.auth.passwordreset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.mdzvtt.shmap.ratelimit.RateLimiter;
import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

class PasswordResetIT extends IntegrationTest {
    private static final String NEW_PASSWORD = "Brand-new-pass-2";

    private ResultActions call(String path, String ip, Object body) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post("/api/v1/auth/" + path)
                .header("X-Forwarded-For", ip)
                .contentType(MediaType.APPLICATION_JSON)
                .content(jsonMapper.writeValueAsString(body)));
    }

    private ResultActions forgot(String email, String ip) throws Exception {
        return call("forgot-password", ip, json("email", email));
    }

    private ResultActions verifyOtp(String email, String otp, String ip) throws Exception {
        return call("verify-otp", ip, json("email", email, "otp", otp));
    }

    private ResultActions reset(String email, String otp, String password, String ip) throws Exception {
        return call("reset-password", ip, json("email", email, "otp", otp, "newPassword", password));
    }

    /** Requests a code and returns the one the (mocked) email service was asked to send. */
    private String requestCode(TestUser user, String ip) throws Exception {
        forgot(user.email(), ip).andExpect(status().isOk());
        ArgumentCaptor<String> otp = ArgumentCaptor.forClass(String.class);
        verify(otpEmailSender).sendOtpEmail(eq(user.email()), otp.capture());
        return otp.getValue();
    }

    private static String wrongCode(String otp) {
        return otp.equals("000000") ? "111111" : "000000";
    }

    private Integer failedAttempts(TestUser user) {
        return jdbc.queryForObject("select failed_attempts from password_reset_token where user_id = ?",
                Integer.class, user.id());
    }

    private long resetTokens(TestUser user) {
        return jdbc.queryForObject("select count(*) from password_reset_token where user_id = ?", Long.class,
                user.id());
    }

    @Nested
    class ForgotPassword {

        @Test
        void emailsASixDigitCodeToAKnownAddress() throws Exception {
            TestUser user = register();

            String otp = requestCode(user, uniqueIp());

            assertThat(otp).matches("\\d{6}");
            assertThat(resetTokens(user)).isEqualTo(1);
            String stored = jdbc.queryForObject("select otp from password_reset_token where user_id = ?",
                    String.class, user.id());
            assertThat(stored).isNotEqualTo(otp).startsWith("$2");
        }

        @Test
        void answersTheSameForAnUnknownAddressAndSendsNothing() throws Exception {
            String unknown = unique("ghost") + "@test.shmap";

            forgot(unknown, uniqueIp())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.message").value("Verification code sent to your email"));

            verify(otpEmailSender, never()).sendOtpEmail(anyString(), anyString());
        }

        @Test
        void stillAnswersSuccessWhenTheEmailCannotBeSent() throws Exception {
            TestUser user = register();
            doThrow(new Exception("Failed to send otp code")).when(otpEmailSender).sendOtpEmail(anyString(),
                    anyString());

            forgot(user.email(), uniqueIp())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Verification code sent to your email"));
        }

        @Test
        void normalizesTheEmail() throws Exception {
            TestUser user = register();

            forgot("  " + user.email().toUpperCase() + " ", uniqueIp()).andExpect(status().isOk());

            verify(otpEmailSender).sendOtpEmail(eq(user.email()), anyString());
        }

        @Test
        void validatesTheEmail() throws Exception {
            forgot("not-an-email", uniqueIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.email").exists());
        }

        @Test
        void aNewCodeReplacesTheOldOne() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String first = requestCode(user, ip);
            redis.delete("auth:reset:code:email:" + RateLimiter.hash(user.email()) + ":1m");

            forgot(user.email(), ip).andExpect(status().isOk());

            assertThat(resetTokens(user)).isEqualTo(1);
            ArgumentCaptor<String> codes = ArgumentCaptor.forClass(String.class);
            verify(otpEmailSender, org.mockito.Mockito.times(2)).sendOtpEmail(eq(user.email()), codes.capture());
            String second = codes.getAllValues().get(1);
            if (!first.equals(second)) {
                verifyOtp(user.email(), first, ip).andExpect(status().isBadRequest());
            }
            verifyOtp(user.email(), second, ip).andExpect(status().isOk());
        }
    }

    @Nested
    class VerifyOtp {

        @Test
        void acceptsTheRightCodeWithoutUsingItUp() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);

            verifyOtp(user.email(), otp, ip)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Verification code verified successfully"));
            verifyOtp(user.email(), otp, ip).andExpect(status().isOk());
            assertThat(resetTokens(user)).isEqualTo(1);
        }

        @Test
        void countsAWrongCode() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);

            verifyOtp(user.email(), wrongCode(otp), ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OTP"))
                    .andExpect(jsonPath("$.fieldErrors.otp").value("Invalid verification code"));

            assertThat(failedAttempts(user)).isEqualTo(1);
        }

        @Test
        void deletesTheCodeAfterFiveWrongAttempts() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);
            for (int i = 0; i < 5; i++) {
                verifyOtp(user.email(), wrongCode(otp), ip).andExpect(status().isBadRequest());
            }

            verifyOtp(user.email(), otp, ip)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("OTP_MAX_ATTEMPTS_EXCEEDED"));

            assertThat(resetTokens(user)).isZero();
            verifyOtp(user.email(), otp, ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OTP"));
        }

        @Test
        void rejectsAnExpiredCode() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);
            jdbc.update("update password_reset_token set expiry_date = now() - interval '1 minute' where user_id = ?",
                    user.id());

            verifyOtp(user.email(), otp, ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("OTP_EXPIRED"));
        }

        @Test
        void rejectsUnknownEmailsAndUsersWithoutACodeLikeAWrongCode() throws Exception {
            TestUser withoutCode = register();
            String ip = uniqueIp();

            verifyOtp(unique("ghost") + "@test.shmap", "123456", ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OTP"));
            verifyOtp(withoutCode.email(), "123456", ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OTP"));
        }

        @Test
        void validatesTheCodeFormat() throws Exception {
            for (String otp : new String[] { "12345", "1234567", "12345a", "" }) {
                verifyOtp("someone@test.shmap", otp, uniqueIp())
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.fieldErrors.otp").exists());
            }
        }
    }

    @Nested
    class ResetPassword {

        @Test
        void changesThePasswordAndSignsOutEverywhere() throws Exception {
            TestUser user = register();
            put(user, "/api/v1/push-tokens", json("token", "ExpoPushToken[" + unique("pr") + "]"))
                    .andExpect(status().isNoContent());
            String ip = uniqueIp();
            String otp = requestCode(user, ip);

            reset(user.email(), otp, NEW_PASSWORD, ip)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Password successfully reset"));

            get(user, "/api/v1/users/me").andExpect(status().isUnauthorized());
            postWithToken(user.refreshToken(), "/api/v1/auth/refresh-token").andExpect(status().isUnauthorized());
            post(null, "/api/v1/auth/authenticate", json("email", user.email(), "password", PASSWORD))
                    .andExpect(status().isUnauthorized());
            login(user.withPassword(NEW_PASSWORD));
            assertThat(jdbc.queryForObject("select count(*) from push_token where user_id = ?", Long.class,
                    user.id())).isZero();
            assertThat(resetTokens(user)).isZero();
        }

        @Test
        void aCodeWorksOnlyOnce() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);
            reset(user.email(), otp, NEW_PASSWORD, ip).andExpect(status().isOk());

            reset(user.email(), otp, "Another-pass-3", ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OTP"));
        }

        @Test
        void keepsThePasswordOnAWrongCode() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);

            reset(user.email(), wrongCode(otp), NEW_PASSWORD, ip).andExpect(status().isBadRequest());

            assertThat(failedAttempts(user)).isEqualTo(1);
            get(user, "/api/v1/users/me").andExpect(status().isOk());
            login(user);
        }

        @Test
        void rejectsAnExpiredCode() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);
            jdbc.update("update password_reset_token set expiry_date = now() - interval '1 second' where user_id = ?",
                    user.id());

            reset(user.email(), otp, NEW_PASSWORD, ip)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("OTP_EXPIRED"));
            login(user);
        }

        @Test
        void validatesTheNewPassword() throws Exception {
            reset("someone@test.shmap", "123456", "short", uniqueIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.newPassword").exists());
            reset("someone@test.shmap", "123456", "ł".repeat(40), uniqueIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.newPassword").value("Password is too long"));
        }
    }

    @Nested
    class RateLimits {

        @Test
        void allowsOneCodePerEmailPerMinute() throws Exception {
            TestUser user = register();
            forgot(user.email(), uniqueIp()).andExpect(status().isOk());

            forgot(user.email(), uniqueIp())
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("RESET_CODE_LIMIT_REACHED"))
                    .andExpect(header().string("Retry-After", org.hamcrest.Matchers.matchesPattern("\\d+")))
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith(
                            "Too many code requests. Try again in ")));
        }

        @Test
        void limitsUnknownEmailsTheSameWay() throws Exception {
            String unknown = unique("ghost") + "@test.shmap";
            forgot(unknown, uniqueIp()).andExpect(status().isOk());

            forgot(unknown, uniqueIp()).andExpect(status().isTooManyRequests());
        }

        @Test
        void allowsTwentyCodeRequestsPerIpPerHour() throws Exception {
            String ip = uniqueIp();
            for (int i = 0; i < 20; i++) {
                forgot(unique("ip") + "@test.shmap", ip).andExpect(status().isOk());
            }

            forgot(unique("ip") + "@test.shmap", ip)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("RESET_CODE_LIMIT_REACHED"));
            forgot(unique("ip") + "@test.shmap", uniqueIp()).andExpect(status().isOk());
        }

        @Test
        void usesTheLastForwardedForHop() throws Exception {
            String proxy = uniqueIp();
            for (int i = 0; i < 20; i++) {
                forgot(unique("hop") + "@test.shmap", uniqueIp() + ", " + proxy).andExpect(status().isOk());
            }

            forgot(unique("hop") + "@test.shmap", "203.0.113.9, " + proxy)
                    .andExpect(status().isTooManyRequests());
        }

        @Test
        void allowsFiftyWrongCodesPerIpPerHour() throws Exception {
            String ip = uniqueIp();
            for (int i = 0; i < 50; i++) {
                verifyOtp(unique("guess") + "@test.shmap", "123456", ip).andExpect(status().isBadRequest());
            }

            verifyOtp(unique("guess") + "@test.shmap", "123456", ip)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("OTP_GUESS_LIMIT_REACHED"))
                    .andExpect(header().string("Retry-After", org.hamcrest.Matchers.matchesPattern("\\d+")));
            reset(unique("guess") + "@test.shmap", "123456", NEW_PASSWORD, ip)
                    .andExpect(status().isTooManyRequests());
        }

        @Test
        void rightCodesDoNotUseUpTheWrongCodeBudget() throws Exception {
            TestUser user = register();
            String ip = uniqueIp();
            String otp = requestCode(user, ip);
            String key = "auth:reset:wrong:ip:" + RateLimiter.hash(ip) + ":1h";
            redis.opsForValue().set(key, "49", java.time.Duration.ofHours(1));

            verifyOtp(user.email(), otp, ip).andExpect(status().isOk());
            verifyOtp(user.email(), otp, ip).andExpect(status().isOk());

            assertThat(redis.opsForValue().get(key)).isEqualTo("49");
        }

        @Test
        void retryAfterNeverExceedsTheWindow() throws Exception {
            TestUser user = register();
            forgot(user.email(), uniqueIp()).andExpect(status().isOk());

            ResultActions limited = forgot(user.email(), uniqueIp()).andExpect(status().isTooManyRequests());

            long retryAfter = Long.parseLong(limited.andReturn().getResponse().getHeader("Retry-After"));
            assertThat(retryAfter).isBetween(1L, 60L);
        }
    }
}
