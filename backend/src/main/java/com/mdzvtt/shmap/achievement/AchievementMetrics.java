package com.mdzvtt.shmap.achievement;

import java.time.Instant;

public record AchievementMetrics(long routes, long distanceMeters, long friends, long largestCrew, Instant joinedAt) {
}
