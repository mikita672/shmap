package com.mdzvtt.shmap.token;

import java.time.Instant;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Component
@RequiredArgsConstructor
class TokenCleanupJob {
    private final TokenRepository tokenRepository;

    @Scheduled(cron = "${app.tokens.cleanup-cron}", zone = "UTC")
    @Transactional
    void deleteRevokedAndExpired() {
        int deleted = tokenRepository.deleteRevokedOrExpired(Instant.now());
        if (deleted > 0) {
            log.info("Deleted {} revoked or expired tokens", deleted);
        }
    }
}
