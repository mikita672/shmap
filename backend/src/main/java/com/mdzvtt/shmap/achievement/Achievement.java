package com.mdzvtt.shmap.achievement;

import java.time.Instant;

public enum Achievement {
    ROUTES_1(AchievementSeries.ROUTES, 1, 1L),
    ROUTES_10(AchievementSeries.ROUTES, 2, 10L),
    ROUTES_50(AchievementSeries.ROUTES, 3, 50L),
    DISTANCE_10_KM(AchievementSeries.DISTANCE, 1, 10_000L),
    DISTANCE_100_KM(AchievementSeries.DISTANCE, 2, 100_000L),
    DISTANCE_500_KM(AchievementSeries.DISTANCE, 3, 500_000L),
    FRIENDS_1(AchievementSeries.FRIENDS, 1, 1L),
    FRIENDS_10(AchievementSeries.FRIENDS, 2, 10L),
    FRIENDS_50(AchievementSeries.FRIENDS, 3, 50L),
    CREW(AchievementSeries.CREW, 1, 4L),
    EARLY_MEMBER(AchievementSeries.EARLY_MEMBER, 1, null);

    public static final Instant EARLY_MEMBER_CUTOFF = Instant.parse("2027-01-01T00:00:00Z");

    private final AchievementSeries series;
    private final int level;
    private final Long threshold;

    Achievement(AchievementSeries series, int level, Long threshold) {
        this.series = series;
        this.level = level;
        this.threshold = threshold;
    }

    public AchievementSeries series() {
        return series;
    }

    public int level() {
        return level;
    }

    public Long threshold() {
        return threshold;
    }

    public Long currentValue(AchievementMetrics metrics) {
        return switch (series) {
            case ROUTES -> metrics.routes();
            case DISTANCE -> metrics.distanceMeters();
            case FRIENDS -> metrics.friends();
            case CREW -> metrics.largestCrew();
            case EARLY_MEMBER -> null;
        };
    }

    public boolean isReachedBy(AchievementMetrics metrics) {
        if (series == AchievementSeries.EARLY_MEMBER) {
            return metrics.joinedAt() != null && metrics.joinedAt().isBefore(EARLY_MEMBER_CUTOFF);
        }
        return currentValue(metrics) >= threshold;
    }
}
