package com.mdzvtt.shmap.achievement;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;

public interface UserAchievementRepository extends JpaRepository<UserAchievement, UserAchievementId> {
        @Query("""
                        select new com.mdzvtt.shmap.achievement.EarnedAchievement(a.id.achievement, a.earnedAt)
                        from UserAchievement a
                        where a.user.id = :userId
                        """)
        List<EarnedAchievement> findEarned(Integer userId);

        @Modifying
        @NativeQuery("""
                        insert into user_achievement (user_id, achievement, earned_at)
                        values (:userId, :#{#achievement.name()}, :earnedAt)
                        on conflict do nothing
                        """)
        void insertIfMissing(Integer userId, Achievement achievement, Instant earnedAt);
}
