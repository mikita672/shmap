package com.mdzvtt.shmap.exception;

import org.springframework.http.HttpStatus;

public class PushReceiptsUnavailableException extends AppException {
    public PushReceiptsUnavailableException(String message) {
        super(ErrorCode.PUSH_RECEIPTS_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE, message);
    }

    public PushReceiptsUnavailableException(String message, Throwable cause) {
        this(message);
        initCause(cause);
    }
}
