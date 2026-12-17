package com.mdzvtt.shmap.route;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface RouteRequestKeyRepository extends JpaRepository<RouteRequestKey, Long> {
    Optional<RouteRequestKey> findByUserIdAndClientId(Integer userId, UUID clientId);
}
