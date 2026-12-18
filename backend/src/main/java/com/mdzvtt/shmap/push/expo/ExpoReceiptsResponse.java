package com.mdzvtt.shmap.push.expo;

import java.util.List;
import java.util.Map;

public record ExpoReceiptsResponse(Map<String, Receipt> data, List<ExpoPushResponse.Error> errors) {

    public record Receipt(String status, String message, ExpoPushResponse.Details details) {
    }
}
