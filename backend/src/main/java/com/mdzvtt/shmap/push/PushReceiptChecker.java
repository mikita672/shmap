package com.mdzvtt.shmap.push;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.BinaryOperator;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
public class PushReceiptChecker {
    private static final Pattern PUSH_TOKEN = Pattern.compile("Expo(nent)?PushToken\\[[^\\]]*]");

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

        logSummary(receipts.values(), removedTokens, due.size() - answered.size() - expired, expired);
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

    private static void logSummary(Collection<PushReceipt> receipts, int removedTokens, long notReady, long expired) {
        List<PushReceipt.CredentialsRejected> rejected = only(PushReceipt.CredentialsRejected.class, receipts);
        List<PushReceipt.Failed> failed = only(PushReceipt.Failed.class, receipts);

        rejected.stream().collect(Collectors.groupingBy(PushReceipt.CredentialsRejected::error))
                .forEach((error, group) -> log.error(
                        "Push credentials were rejected and need fixing: {} for {} push(es), e.g. {}", error,
                        group.size(), hideTokens(group.getFirst().message())));
        failed.stream().collect(Collectors.groupingBy(PushReceipt.Failed::error))
                .forEach((error, group) -> log.warn("Pushes weren't delivered: {} for {} push(es), e.g. {}", error,
                        group.size(), hideTokens(group.getFirst().message())));
        log.info("Push receipts: {} delivered, {} dead token(s) removed, {} failed, {} not ready, {} expired",
                only(PushReceipt.Delivered.class, receipts).size(), removedTokens, rejected.size() + failed.size(),
                notReady, expired);
    }

    private static <T extends PushReceipt> List<T> only(Class<T> type, Collection<PushReceipt> receipts) {
        return receipts.stream().filter(type::isInstance).map(type::cast).toList();
    }

    private static String hideTokens(String message) {
        return message == null ? "no message" : PUSH_TOKEN.matcher(message).replaceAll("<push token>");
    }
}
