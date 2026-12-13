package com.mdzvtt.shmap.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class PlaceSearchUnavailableException extends AppException implements RetryAfter {
    private final Long retryAfterSeconds;

    public PlaceSearchUnavailableException(Long retryAfterSeconds) {
        super(ErrorCode.PLACE_SEARCH_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
                "Place search is unavailable right now. Try again later");
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
