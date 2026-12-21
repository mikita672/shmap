package com.mdzvtt.shmap.route;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface RouteRequestKeyRepository extends JpaRepository<RouteRequestKey, Long> {
    Optional<RouteRequestKey> findByUserIdAndClientId(Integer userId, UUID clientId);

    @Modifying
    @Query("delete from RouteRequestKey k where k.createdAt < :before")
    int deleteCreatedBefore(Instant before);
}
