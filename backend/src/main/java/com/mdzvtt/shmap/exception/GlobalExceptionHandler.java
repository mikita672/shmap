package com.mdzvtt.shmap.exception;

import com.mdzvtt.shmap.user.User;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.apache.tomcat.util.http.InvalidParameterException;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.ConstraintViolationException.ConstraintKind;
import org.hibernate.exception.DataException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.ErrorResponse;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Supplier;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

        private static final Map<String, Supplier<AppException>> UNIQUE_CONSTRAINT_EXCEPTIONS = Map.of(
                        User.EMAIL_UNIQUE_CONSTRAINT, DuplicateEmailException::new,
                        User.USERNAME_UNIQUE_CONSTRAINT, DuplicateUsernameException::new);

        @ExceptionHandler(AppException.class)
        public ResponseEntity<ApiErrorResponse> handleAppException(AppException ex, HttpServletRequest request) {
                log.warn("Application exception [{} - {}] at {}: {}", ex.getErrorCode(), ex.getHttpStatus(),
                                request.getRequestURI(), ex.getMessage());

                Map<String, String> fieldErrors = null;
                if (ex.getField() != null) {
                        fieldErrors = Map.of(ex.getField(), ex.getMessage());
                }

                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(ex.getHttpStatus().value())
                                .code(ex.getErrorCode())
                                .message(ex.getMessage())
                                .error(ex.getMessage())
                                .path(request.getRequestURI())
                                .fieldErrors(fieldErrors)
                                .build();

                ResponseEntity.BodyBuilder builder = ResponseEntity.status(ex.getHttpStatus());
                if (ex instanceof RetryAfter retryAfter && retryAfter.getRetryAfterSeconds() != null) {
                        builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfter.getRetryAfterSeconds()));
                }
                return builder.body(response);
        }

        @ExceptionHandler(MethodArgumentNotValidException.class)
        public ResponseEntity<ApiErrorResponse> handleValidationException(MethodArgumentNotValidException ex,
                        HttpServletRequest request) {
                log.warn("Validation failed for request to {}: {} error(s)", request.getRequestURI(),
                                ex.getBindingResult().getErrorCount());

                Map<String, String> fieldErrors = new TreeMap<>();
                List<FieldError> orderedErrors = ex.getBindingResult().getFieldErrors().stream()
                                .sorted(ValidationErrorOrder.BY_RULE)
                                .toList();
                for (FieldError fieldError : orderedErrors) {
                        fieldErrors.putIfAbsent(fieldError.getField(), fieldError.getDefaultMessage());
                }

                String message = "Validation failed for one or more fields";
                if (!fieldErrors.isEmpty()) {
                        message = fieldErrors.values().iterator().next();
                }

                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.BAD_REQUEST.value())
                                .code(ErrorCode.VALIDATION_FAILED)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .fieldErrors(fieldErrors)
                                .build();

                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        }

        @ExceptionHandler(HandlerMethodValidationException.class)
        public ResponseEntity<ApiErrorResponse> handleHandlerMethodValidation(HandlerMethodValidationException ex,
                        HttpServletRequest request) {
                log.warn("Parameter validation failed for request to {}: {} parameter(s)", request.getRequestURI(),
                                ex.getParameterValidationResults().size());

                Map<String, String> fieldErrors = new TreeMap<>();
                for (ParameterValidationResult result : ex.getParameterValidationResults()) {
                        fieldErrors.putIfAbsent(result.getMethodParameter().getParameterName(),
                                        Collections.min(result.getResolvableErrors(), ValidationErrorOrder.BY_RULE)
                                                        .getDefaultMessage());
                }

                String message = "Validation failed for one or more parameters";
                if (!fieldErrors.isEmpty()) {
                        message = fieldErrors.values().iterator().next();
                }

                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.BAD_REQUEST.value())
                                .code(ErrorCode.VALIDATION_FAILED)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .fieldErrors(fieldErrors)
                                .build();

                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        }

        @ExceptionHandler({ BadCredentialsException.class, UsernameNotFoundException.class })
        public ResponseEntity<ApiErrorResponse> handleAuthenticationException(Exception ex,
                        HttpServletRequest request) {
                log.warn("Authentication failed at {}: {}", request.getRequestURI(), ex.getMessage());

                String message = "Invalid email or password";
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.UNAUTHORIZED.value())
                                .code(ErrorCode.INVALID_CREDENTIALS)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(response);
        }

        @ExceptionHandler(DataIntegrityViolationException.class)
        public ResponseEntity<ApiErrorResponse> handleDataIntegrityViolation(DataIntegrityViolationException ex,
                        HttpServletRequest request) {
                ConstraintViolationException violation = findCause(ex, ConstraintViolationException.class);
                if (violation != null) {
                        String constraintName = violation.getConstraintName();
                        log.warn("Constraint violation at {}: {} {}", request.getRequestURI(), violation.getKind(),
                                        constraintName);

                        if (violation.getKind() == ConstraintKind.UNIQUE && constraintName != null) {
                                Supplier<AppException> knownViolation = UNIQUE_CONSTRAINT_EXCEPTIONS
                                                .get(constraintName);
                                if (knownViolation != null) {
                                        return handleAppException(knownViolation.get(), request);
                                }
                        }

                        return errorResponse(HttpStatus.CONFLICT, ErrorCode.CONFLICT,
                                        "This changed at the same time as another update. Refresh and try again.",
                                        request);
                }

                DataException dataException = findCause(ex, DataException.class);
                if (dataException != null) {
                        log.warn("Data exception at {} [{}]: {}", request.getRequestURI(),
                                        dataException.getSQLState(), dataException.getErrorMessage());
                        return errorResponse(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED,
                                        "One of the values is too long or contains characters that aren't allowed.",
                                        request);
                }

                log.warn("Data integrity violation without a constraint at {}", request.getRequestURI());
                return errorResponse(HttpStatus.CONFLICT, ErrorCode.VALIDATION_FAILED,
                                "A database constraint violation occurred", request);
        }

        @ExceptionHandler(IllegalStateException.class)
        public ResponseEntity<ApiErrorResponse> handleIllegalStateException(IllegalStateException ex,
                        HttpServletRequest request) {
                log.warn("Illegal state exception at {}: {}", request.getRequestURI(), ex.getMessage());

                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.CONFLICT.value())
                                .code(ErrorCode.EMAIL_ALREADY_EXISTS)
                                .message(ex.getMessage())
                                .error(ex.getMessage())
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(HttpStatus.CONFLICT).body(response);
        }

        @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
        public ResponseEntity<ApiErrorResponse> handleHttpMessageNotReadable(
                        org.springframework.http.converter.HttpMessageNotReadableException ex,
                        HttpServletRequest request) {
                log.warn("Malformed request body at {}: {}", request.getRequestURI(), ex.getMessage());

                String message = "Malformed request body";
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.BAD_REQUEST.value())
                                .code(ErrorCode.VALIDATION_FAILED)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        }

        @ExceptionHandler(InvalidParameterException.class)
        public ResponseEntity<ApiErrorResponse> handleUnreadableParameters(InvalidParameterException ex,
                        HttpServletRequest request) {
                HttpStatus status = HttpStatus.valueOf(ex.getErrorCode());
                log.warn("Unreadable request parameters at {}: {}", request.getRequestURI(), status.value());

                return errorResponse(status, mapStatusToErrorCode(status), "The request parameters couldn't be read",
                                request);
        }

        @ExceptionHandler(MethodArgumentTypeMismatchException.class)
        public ResponseEntity<ApiErrorResponse> handleMethodArgumentTypeMismatch(
                        MethodArgumentTypeMismatchException ex, HttpServletRequest request) {
                log.warn("Invalid value for parameter '{}' at {}: {}", ex.getName(), request.getRequestURI(),
                                ex.getValue());

                String message = "Invalid value for " + ex.getName();
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.BAD_REQUEST.value())
                                .code(ErrorCode.VALIDATION_FAILED)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .fieldErrors(Map.of(ex.getName(), message))
                                .build();

                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        }

        @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
        public ResponseEntity<ApiErrorResponse> handleMethodNotSupported(
                        HttpRequestMethodNotSupportedException ex, HttpServletRequest request) {
                log.warn("Method {} not supported at {}", ex.getMethod(), request.getRequestURI());

                String message = "Method " + ex.getMethod() + " is not supported for this endpoint";
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.METHOD_NOT_ALLOWED.value())
                                .code(ErrorCode.METHOD_NOT_ALLOWED)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                Set<HttpMethod> supportedMethods = ex.getSupportedHttpMethods();
                return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                                .allow(supportedMethods != null ? supportedMethods.toArray(HttpMethod[]::new)
                                                : new HttpMethod[0])
                                .body(response);
        }

        @ExceptionHandler({
                        NoResourceFoundException.class,
                        HttpMediaTypeNotSupportedException.class,
                        HttpMediaTypeNotAcceptableException.class,
                        ServletRequestBindingException.class,
                        ErrorResponseException.class
        })
        public ResponseEntity<ApiErrorResponse> handleErrorResponse(ErrorResponse ex, HttpServletRequest request) {
                HttpStatusCode status = ex.getStatusCode();
                String detail = ex.getBody().getDetail();
                String message = detail != null ? detail : status.toString();
                log.warn("Request failed with {} at {}: {}", status.value(), request.getRequestURI(), message);

                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(status.value())
                                .code(mapStatusToErrorCode(status))
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(status)
                                .headers(ex.getHeaders())
                                .body(response);
        }

        private static ErrorCode mapStatusToErrorCode(HttpStatusCode status) {
                return switch (status.value()) {
                        case 400 -> ErrorCode.BAD_REQUEST;
                        case 404 -> ErrorCode.NOT_FOUND;
                        case 405 -> ErrorCode.METHOD_NOT_ALLOWED;
                        case 406 -> ErrorCode.NOT_ACCEPTABLE;
                        case 415 -> ErrorCode.UNSUPPORTED_MEDIA_TYPE;
                        default -> status.is5xxServerError()
                                        ? ErrorCode.INTERNAL_SERVER_ERROR
                                        : ErrorCode.BAD_REQUEST;
                };
        }

        @ExceptionHandler(Exception.class)
        public ResponseEntity<ApiErrorResponse> handleGeneralException(Exception ex, HttpServletRequest request) {
                log.error("Unhandled exception at {}: ", request.getRequestURI(), ex);

                String message = "An unexpected error occurred. Please try again later.";
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(HttpStatus.INTERNAL_SERVER_ERROR.value())
                                .code(ErrorCode.INTERNAL_SERVER_ERROR)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }

        private static ResponseEntity<ApiErrorResponse> errorResponse(HttpStatus status, ErrorCode code,
                        String message, HttpServletRequest request) {
                ApiErrorResponse response = ApiErrorResponse.builder()
                                .timestamp(Instant.now())
                                .status(status.value())
                                .code(code)
                                .message(message)
                                .error(message)
                                .path(request.getRequestURI())
                                .build();

                return ResponseEntity.status(status).body(response);
        }

        private static <T extends Throwable> T findCause(Throwable ex, Class<T> type) {
                for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                        if (type.isInstance(cause)) {
                                return type.cast(cause);
                        }
                }
                return null;
        }
}
