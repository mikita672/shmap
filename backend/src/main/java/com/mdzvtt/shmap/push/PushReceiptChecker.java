package com.mdzvtt.shmap.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
public class PushReceiptChecker {
    private final PushReceiptQueue queue;
    private final PushReceipts pushReceipts;

    public void check() {
        Instant now = Instant.now();
        List<PendingReceipt> due = queue.findDue(now);
        List<PushReceipt> receipts = pushReceipts.fetch(due.stream().map(PendingReceipt::ticketId).toList());

        Set<String> answeredIds = receipts.stream().map(PushReceipt::ticketId).collect(Collectors.toSet());
        List<PendingReceipt> answered = due.stream()
                .filter(pending -> answeredIds.contains(pending.ticketId()))
                .toList();
        queue.remove(answered);
        long expired = queue.dropExpired(now);

        long delivered = receipts.stream().filter(PushReceipt.Delivered.class::isInstance).count();
        log.info("Push receipts: {} delivered, {} not delivered, {} not ready, {} expired", delivered,
                receipts.size() - delivered, due.size() - answered.size() - expired, expired);
    }
}
