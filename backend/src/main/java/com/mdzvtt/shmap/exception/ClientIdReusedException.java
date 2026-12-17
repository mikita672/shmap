package com.mdzvtt.shmap.exception;

import org.springframework.http.HttpStatus;

public class ClientIdReusedException extends AppException {
    public ClientIdReusedException() {
        super(ErrorCode.CLIENT_ID_REUSED, HttpStatus.CONFLICT, "This clientId was already used for another request");
    }
}
