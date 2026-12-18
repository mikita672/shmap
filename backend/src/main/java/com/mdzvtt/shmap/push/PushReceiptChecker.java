package com.mdzvtt.shmap.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class PushReceiptChecker {
    private final PushReceiptQueue queue;

    public void check() {
        Instant now = Instant.now();
        List<PendingReceipt> due = queue.findDue(now);
        long expired = queue.dropExpired(now);
        log.info("Push receipts: {} due, {} expired", due.size(), expired);
    }
}
