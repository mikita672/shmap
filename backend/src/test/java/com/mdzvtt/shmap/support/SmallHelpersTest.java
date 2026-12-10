package com.mdzvtt.shmap.support;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;

import com.mdzvtt.shmap.exception.PasswordResetLimitException;
import com.mdzvtt.shmap.ratelimit.ClientIp;
import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserNames;

class SmallHelpersTest {

    @Test
    void clientIpIsTheLastForwardedHop() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.1");
        assertThat(ClientIp.of(request)).isEqualTo("10.0.0.1");

        request.addHeader("X-Forwarded-For", "1.1.1.1, 2.2.2.2 ,  3.3.3.3 ");
        assertThat(ClientIp.of(request)).isEqualTo("3.3.3.3");
    }

    @Test
    void clientIpFallsBackWhenTheLastHopIsEmpty() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.2");
        request.addHeader("X-Forwarded-For", "1.1.1.1, ");

        assertThat(ClientIp.of(request)).isEqualTo("10.0.0.2");
    }

    @ParameterizedTest
    @CsvSource({
            "1, 1 second",
            "59, 59 seconds",
            "60, 1 minute",
            "61, 2 minutes",
            "3599, 60 minutes",
            "3600, 1 hour",
            "3601, 2 hours" })
    void resetLimitMessagesRoundTheWaitUp(long seconds, String text) {
        assertThat(PasswordResetLimitException.codeRequests(seconds).getMessage())
                .isEqualTo("Too many code requests. Try again in " + text + ".");
        assertThat(PasswordResetLimitException.wrongCodes(seconds).getMessage())
                .isEqualTo("Too many wrong codes. Try again in " + text + ".");
        assertThat(PasswordResetLimitException.codeRequests(seconds).getRetryAfterSeconds()).isEqualTo(seconds);
    }

    @Test
    void namesAreStrippedAndCappedOnWholeCharacters() {
        String emoji = new String(Character.toChars(0x1F600));

        assertThat(UserNames.stripAndCap("  Anna  ")).isEqualTo("Anna");
        assertThat(UserNames.stripAndCap("a".repeat(50))).hasSize(50);
        assertThat(UserNames.stripAndCap("a".repeat(60))).isEqualTo("a".repeat(50));
        assertThat(UserNames.stripAndCap("a".repeat(49) + emoji + "b")).isEqualTo("a".repeat(49));
        assertThat(UserNames.stripAndCap("a".repeat(48) + emoji + "b")).isEqualTo("a".repeat(48) + emoji);
        assertThat(UserNames.stripAndCap("a".repeat(49) + " b")).isEqualTo("a".repeat(49));
    }

    @Test
    void identifiersAreTrimmedAndLowercasedWithoutLocaleSurprises() {
        assertThat(UserIdentifiers.normalizeEmail("  Anna.Nowak@Example.COM ")).isEqualTo("anna.nowak@example.com");
        assertThat(UserIdentifiers.normalizeUsername("TITLE")).isEqualTo("title");
        assertThat(UserIdentifiers.normalizeEmail(null)).isNull();
    }
}
