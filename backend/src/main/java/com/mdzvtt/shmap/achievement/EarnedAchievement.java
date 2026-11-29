package com.mdzvtt.shmap.achievement;

import java.time.Instant;

public record EarnedAchievement(Achievement achievement, Instant earnedAt) {
}
