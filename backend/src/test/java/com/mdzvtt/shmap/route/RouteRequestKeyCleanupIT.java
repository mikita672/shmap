package com.mdzvtt.shmap.route;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.mdzvtt.shmap.support.IntegrationTest;

class RouteRequestKeyCleanupIT extends IntegrationTest {

    @Autowired
    RouteRequestKeyCleanupJob job;

    private UUID keyCreated(Integer userId, Duration ago) {
        UUID clientId = UUID.randomUUID();
        jdbc.update("""
                insert into route_request_key (id, user_id, client_id, kind, created_at)
                values (nextval('route_request_key_seq'), ?, ?, 'CREATE_ROUTE', ?)
                """, userId, clientId, Timestamp.from(Instant.now().minus(ago)));
        return clientId;
    }

    private long count(UUID clientId) {
        return jdbc.queryForObject("select count(*) from route_request_key where client_id = ?", Long.class, clientId);
    }

    @Test
    void deletesKeysOlderThanADayAndKeepsNewerOnes() throws Exception {
        Integer userId = register().id();
        UUID old = keyCreated(userId, Duration.ofHours(25));
        UUID recent = keyCreated(userId, Duration.ofHours(23));

        job.deleteOldKeys();

        assertThat(count(old)).isZero();
        assertThat(count(recent)).isEqualTo(1);
    }
}
