package com.mdzvtt.shmap.feed;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.exception.InvalidCursorException;

class FeedCursorTest {

    private static String encoded(String raw) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void roundTripsWithMicrosecondPrecision() {
        FeedCursor cursor = new FeedCursor(Instant.parse("2026-11-15T10:15:30.123456Z"), 42L);

        assertThat(FeedCursor.decode(cursor.encode())).isEqualTo(cursor);
    }

    @Test
    void dropsNanosecondsBeyondTheDatabasePrecision() {
        FeedCursor cursor = new FeedCursor(Instant.parse("2026-11-15T10:15:30.123456789Z"), 1L);

        assertThat(FeedCursor.decode(cursor.encode()).completedAt())
                .isEqualTo(Instant.parse("2026-11-15T10:15:30.123456Z"));
    }

    @Test
    void isUrlSafeWithoutPadding() {
        String value = new FeedCursor(Instant.parse("1999-12-31T23:59:59.999999Z"), Long.MAX_VALUE).encode();

        assertThat(value).doesNotContain("=", "+", "/");
    }

    @Test
    void handlesTimesBeforeTheEpoch() {
        FeedCursor cursor = new FeedCursor(Instant.parse("1960-01-01T00:00:00.000001Z"), 3L);

        assertThat(FeedCursor.decode(cursor.encode())).isEqualTo(cursor);
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "!!!", "1:2:3", "1", "x:1", "1:x", ":", "1:", "99999999999999999999:1" })
    void rejectsAnythingElse(String raw) {
        assertThatThrownBy(() -> FeedCursor.decode(encoded(raw))).isInstanceOf(InvalidCursorException.class);
    }

    @Test
    void rejectsTextThatIsNotBase64() {
        assertThatThrownBy(() -> FeedCursor.decode("not base64 at all")).isInstanceOf(InvalidCursorException.class);
    }
}
