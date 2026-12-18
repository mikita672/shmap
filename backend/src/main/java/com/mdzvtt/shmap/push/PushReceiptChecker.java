package com.mdzvtt.shmap.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.BinaryOperator;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
public class PushReceiptChecker {
    private final PushReceiptQueue queue;
    private final PushReceipts pushReceipts;
    private final PushTokenService pushTokenService;

    public void check() {
        Instant now = Instant.now();
        List<PendingReceipt> due = queue.findDue(now);
        Map<String, PushReceipt> receipts = pushReceipts.fetch(due.stream().map(PendingReceipt::ticketId).toList())
                .stream()
                .collect(Collectors.toMap(PushReceipt::ticketId, Function.identity()));
        List<PendingReceipt> answered = due.stream()
                .filter(pending -> receipts.containsKey(pending.ticketId()))
                .toList();

        int removedTokens = removeDeadTokens(answered, receipts);
        queue.remove(answered);
        long expired = queue.dropExpired(now);

        long delivered = receipts.values().stream().filter(PushReceipt.Delivered.class::isInstance).count();
        log.info("Push receipts: {} delivered, {} not delivered, {} dead token(s) removed, {} not ready, {} expired",
                delivered, receipts.size() - delivered, removedTokens, due.size() - answered.size() - expired,
                expired);
    }

    private int removeDeadTokens(List<PendingReceipt> answered, Map<String, PushReceipt> receipts) {
        Map<String, Instant> lastSentAt = answered.stream()
                .filter(pending -> receipts.get(pending.ticketId()) instanceof PushReceipt.DeviceNotRegistered)
                .collect(Collectors.toMap(PendingReceipt::token, PendingReceipt::sentAt,
                        BinaryOperator.maxBy(Instant::compareTo)));
        return lastSentAt.entrySet().stream()
                .mapToInt(dead -> pushTokenService.removeIfNotRegisteredSince(dead.getKey(), dead.getValue()))
                .sum();
    }
}
