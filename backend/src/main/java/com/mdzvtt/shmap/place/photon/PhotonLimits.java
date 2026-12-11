package com.mdzvtt.shmap.place.photon;

import org.springframework.http.HttpHeaders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientResponseException;

public final class PhotonLimits {
    private static final String PER_SECOND_LIMIT = "\"rate_limited\"";

    private PhotonLimits() {
    }

    public static boolean isPerSecondLimit(Throwable error) {
        return error instanceof HttpClientErrorException.TooManyRequests tooManyRequests
                && tooManyRequests.getResponseBodyAsString().contains(PER_SECOND_LIMIT);
    }

    public static Long retryAfterSeconds(Throwable error) {
        if (!(error instanceof RestClientResponseException response) || response.getResponseHeaders() == null) {
            return null;
        }
        String retryAfter = response.getResponseHeaders().getFirst(HttpHeaders.RETRY_AFTER);
        if (retryAfter == null) {
            return null;
        }
        try {
            long seconds = Long.parseLong(retryAfter.strip());
            return seconds >= 0 ? seconds : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
