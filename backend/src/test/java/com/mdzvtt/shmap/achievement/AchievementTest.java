package com.mdzvtt.shmap.achievement;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;

class AchievementTest {

    private static AchievementMetrics metrics(long routes, long distance, long friends, long crew, Instant joinedAt) {
        return new AchievementMetrics(routes, distance, friends, crew, joinedAt);
    }

    @Test
    void thresholdsAreInclusive() {
        assertThat(Achievement.ROUTES_10.isReachedBy(metrics(9, 0, 0, 0, null))).isFalse();
        assertThat(Achievement.ROUTES_10.isReachedBy(metrics(10, 0, 0, 0, null))).isTrue();
        assertThat(Achievement.DISTANCE_10_KM.isReachedBy(metrics(0, 9_999, 0, 0, null))).isFalse();
        assertThat(Achievement.DISTANCE_10_KM.isReachedBy(metrics(0, 10_000, 0, 0, null))).isTrue();
        assertThat(Achievement.FRIENDS_50.isReachedBy(metrics(0, 0, 50, 0, null))).isTrue();
        assertThat(Achievement.CREW.isReachedBy(metrics(0, 0, 0, 3, null))).isFalse();
        assertThat(Achievement.CREW.isReachedBy(metrics(0, 0, 0, 4, null))).isTrue();
    }

    @Test
    void earlyMembersJoinedBefore2027() {
        assertThat(Achievement.EARLY_MEMBER.isReachedBy(metrics(0, 0, 0, 0, Instant.parse("2026-12-31T23:59:59Z"))))
                .isTrue();
        assertThat(Achievement.EARLY_MEMBER.isReachedBy(metrics(0, 0, 0, 0, Achievement.EARLY_MEMBER_CUTOFF)))
                .isFalse();
        assertThat(Achievement.EARLY_MEMBER.isReachedBy(metrics(0, 0, 0, 0, null))).isFalse();
        assertThat(Achievement.EARLY_MEMBER.currentValue(metrics(1, 1, 1, 1, Instant.now()))).isNull();
    }

    @Test
    void eachSeriesReadsItsOwnMetric() {
        AchievementMetrics metrics = metrics(1, 2, 3, 4, null);

        assertThat(Achievement.ROUTES_1.currentValue(metrics)).isEqualTo(1);
        assertThat(Achievement.DISTANCE_500_KM.currentValue(metrics)).isEqualTo(2);
        assertThat(Achievement.FRIENDS_1.currentValue(metrics)).isEqualTo(3);
        assertThat(Achievement.CREW.currentValue(metrics)).isEqualTo(4);
    }

    @Test
    void seriesHaveRisingLevelsAndThresholds() {
        for (AchievementSeries series : AchievementSeries.values()) {
            long previous = Long.MIN_VALUE;
            int level = 0;
            for (Achievement achievement : Achievement.values()) {
                if (achievement.series() != series) {
                    continue;
                }
                assertThat(achievement.level()).isEqualTo(++level);
                if (achievement.threshold() != null) {
                    assertThat(achievement.threshold()).isGreaterThan(previous);
                    previous = achievement.threshold();
                }
            }
            assertThat(level).as(series.name()).isPositive();
        }
    }
}
