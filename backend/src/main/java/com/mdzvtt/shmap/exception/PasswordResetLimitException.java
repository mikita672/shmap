package com.mdzvtt.shmap.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class PasswordResetLimitException extends AppException implements RetryAfter {
    private final Long retryAfterSeconds;

    private PasswordResetLimitException(ErrorCode errorCode, String message, long retryAfterSeconds) {
        super(errorCode, HttpStatus.TOO_MANY_REQUESTS, message);
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public static PasswordResetLimitException codeRequests(long retryAfterSeconds) {
        return new PasswordResetLimitException(ErrorCode.RESET_CODE_LIMIT_REACHED,
                "Too many code requests. Try again in " + waitText(retryAfterSeconds) + ".", retryAfterSeconds);
    }

    public static PasswordResetLimitException wrongCodes(long retryAfterSeconds) {
        return new PasswordResetLimitException(ErrorCode.OTP_GUESS_LIMIT_REACHED,
                "Too many wrong codes. Try again in " + waitText(retryAfterSeconds) + ".", retryAfterSeconds);
    }

    private static String waitText(long seconds) {
        if (seconds < 60) {
            return count(seconds, "second");
        }
        if (seconds < 3600) {
            return count(Math.ceilDiv(seconds, 60), "minute");
        }
        return count(Math.ceilDiv(seconds, 3600), "hour");
    }

    private static String count(long amount, String unit) {
        return amount + " " + unit + (amount == 1 ? "" : "s");
    }
}
