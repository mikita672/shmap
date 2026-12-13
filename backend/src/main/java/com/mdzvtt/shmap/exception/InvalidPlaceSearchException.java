package com.mdzvtt.shmap.exception;

import org.springframework.http.HttpStatus;

public class InvalidPlaceSearchException extends AppException {
    public InvalidPlaceSearchException(String message, String field) {
        super(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message, field);
    }
}
