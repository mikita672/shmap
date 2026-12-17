package com.mdzvtt.shmap.route;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Slf4j
@Component
@RequiredArgsConstructor
@EnableConfigurationProperties(RouteRequestKeyProperties.class)
class RouteRequestKeyCleanupJob {
    private final RouteRequestKeyRepository routeRequestKeyRepository;
    private final RouteRequestKeyProperties properties;

    @Scheduled(cron = "${app.route-request-keys.cleanup-cron}", zone = "UTC")
    @Transactional
    void deleteOldKeys() {
        int deleted = routeRequestKeyRepository.deleteCreatedBefore(Instant.now().minus(properties.ttl()));
        if (deleted > 0) {
            log.info("Deleted {} route request keys", deleted);
        }
    }
}
