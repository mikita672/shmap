package com.mdzvtt.shmap.achievement.dto;

import com.mdzvtt.shmap.achievement.Achievement;
import com.mdzvtt.shmap.achievement.AchievementSeries;

import java.time.Instant;

public record AchievementResponse(
        Achievement achievement,
        AchievementSeries series,
        int level,
        Long threshold,
        Instant earnedAt,
        Long current) {

    public static AchievementResponse of(Achievement achievement, Instant earnedAt, Long current) {
        return new AchievementResponse(
                achievement,
                achievement.series(),
                achievement.level(),
                achievement.threshold(),
                earnedAt,
                current);
    }
}
