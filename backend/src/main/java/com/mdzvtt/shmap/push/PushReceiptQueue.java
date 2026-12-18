package com.mdzvtt.shmap.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
@EnableConfigurationProperties(PushReceiptProperties.class)
class PushReceiptQueue {
    private static final String KEY = "push:receipts:pending";
    private static final String SEPARATOR = "|";

    private final StringRedisTemplate redis;
    private final PushReceiptProperties properties;

    void add(List<PushResult.Sent> sent, Instant sentAt) {
        double score = sentAt.toEpochMilli();
        Set<TypedTuple<String>> entries = sent.stream()
                .filter(push -> push.ticketId() != null)
                .map(push -> TypedTuple.of(push.ticketId() + SEPARATOR + push.token(), score))
                .collect(Collectors.toSet());
        if (entries.isEmpty()) {
            return;
        }
        try {
            redis.opsForZSet().add(KEY, entries);
            redis.expire(KEY, properties.keepFor());
        } catch (DataAccessException e) {
            log.warn("Could not save {} push ticket(s), their receipts won't be checked: {}", entries.size(),
                    e.getMessage());
        }
    }
}
