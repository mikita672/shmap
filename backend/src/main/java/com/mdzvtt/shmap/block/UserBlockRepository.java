package com.mdzvtt.shmap.block;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface UserBlockRepository extends JpaRepository<UserBlock, Long> {
    boolean existsByBlockerIdAndBlockedId(Integer blockerId, Integer blockedId);

    @EntityGraph(attributePaths = "blocked")
    List<UserBlock> findByBlockerIdOrderByCreatedAtDesc(Integer blockerId);

    @Modifying
    @Query("""
            delete from UserBlock b
            where b.blocker.id = :blockerId and b.blocked.id = :blockedId
            """)
    int deleteByBlockerIdAndBlockedId(Integer blockerId, Integer blockedId);

    default boolean existsBetween(Integer userId, Integer otherUserId) {
        return existsByBlockerIdAndBlockedId(userId, otherUserId)
                || existsByBlockerIdAndBlockedId(otherUserId, userId);
    }
}
