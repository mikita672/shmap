package com.mdzvtt.shmap.push.expo;

import com.mdzvtt.shmap.exception.PushReceiptsUnavailableException;
import com.mdzvtt.shmap.push.PushReceipt;
import com.mdzvtt.shmap.push.PushReceipts;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
public class ExpoPushReceipts implements PushReceipts {
    private static final int BATCH_SIZE = 1000;

    private final ExpoPushApi api;

    @Override
    public List<PushReceipt> fetch(List<String> ticketIds) {
        List<PushReceipt> receipts = new ArrayList<>(ticketIds.size());
        for (int from = 0; from < ticketIds.size(); from += BATCH_SIZE) {
            List<String> batch = ticketIds.subList(from, Math.min(from + BATCH_SIZE, ticketIds.size()));
            fetchBatch(batch).forEach((ticketId, receipt) -> receipts.add(toReceipt(ticketId, receipt)));
        }
        return receipts;
    }

    private Map<String, ExpoReceiptsResponse.Receipt> fetchBatch(List<String> ticketIds) {
        ExpoReceiptsResponse response;
        try {
            response = api.getReceipts(new ExpoReceiptsRequest(ticketIds));
        } catch (RestClientException e) {
            log.warn("Expo receipts call failed: {}", e.getMessage());
            throw new PushReceiptsUnavailableException("Expo receipts are unavailable", e);
        }
        if (response == null || response.data() == null) {
            log.warn("Expo receipts answered with an unexpected body: {}", response);
            throw new PushReceiptsUnavailableException("Expo receipts are unavailable");
        }
        return response.data();
    }

    private static PushReceipt toReceipt(String ticketId, ExpoReceiptsResponse.Receipt receipt) {
        if ("ok".equals(receipt.status())) {
            return new PushReceipt.Delivered(ticketId);
        }
        String error = receipt.details() == null || receipt.details().error() == null
                ? "unknown"
                : receipt.details().error();
        return switch (error) {
            case "DeviceNotRegistered" -> new PushReceipt.DeviceNotRegistered(ticketId);
            case "InvalidCredentials", "MismatchSenderId" ->
                new PushReceipt.CredentialsRejected(ticketId, error, receipt.message());
            default -> new PushReceipt.Failed(ticketId, error, receipt.message());
        };
    }
}
