package com.mdzvtt.shmap.push;

import com.mdzvtt.shmap.exception.PushReceiptsUnavailableException;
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
import java.util.function.Supplier;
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
                .map(push -> TypedTuple.of(toEntry(push.ticketId(), push.token()), score))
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

    List<PendingReceipt> findDue(Instant now) {
        long sentBefore = now.minus(properties.checkAfter()).toEpochMilli();
        Set<TypedTuple<String>> entries = callRedis(
                () -> redis.opsForZSet().rangeByScoreWithScores(KEY, 0, sentBefore));
        return entries.stream().map(PushReceiptQueue::toPendingReceipt).toList();
    }

    void remove(List<PendingReceipt> receipts) {
        if (receipts.isEmpty()) {
            return;
        }
        Object[] entries = receipts.stream()
                .map(receipt -> toEntry(receipt.ticketId(), receipt.token()))
                .toArray();
        callRedis(() -> redis.opsForZSet().remove(KEY, entries));
    }

    long dropExpired(Instant now) {
        long sentBefore = now.minus(properties.keepFor()).toEpochMilli();
        return callRedis(() -> redis.opsForZSet().removeRangeByScore(KEY, 0, sentBefore));
    }

    private static String toEntry(String ticketId, String token) {
        return ticketId + SEPARATOR + token;
    }

    private static PendingReceipt toPendingReceipt(TypedTuple<String> entry) {
        String value = entry.getValue();
        int separator = value.indexOf(SEPARATOR);
        return new PendingReceipt(value.substring(0, separator), value.substring(separator + SEPARATOR.length()),
                Instant.ofEpochMilli(entry.getScore().longValue()));
    }

    private static <T> T callRedis(Supplier<T> command) {
        try {
            return command.get();
        } catch (DataAccessException e) {
            throw new PushReceiptsUnavailableException("Redis is unavailable", e);
        }
    }
}
