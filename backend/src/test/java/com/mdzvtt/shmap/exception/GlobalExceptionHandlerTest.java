package com.mdzvtt.shmap.exception;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.util.List;

import org.apache.tomcat.util.http.InvalidParameterException;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.ConstraintViolationException.ConstraintKind;
import org.hibernate.exception.DataException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.BadCredentialsException;

import com.mdzvtt.shmap.user.User;

import jakarta.persistence.PersistenceException;

class GlobalExceptionHandlerTest {

        private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
        private final MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/test");

        private static DataIntegrityViolationException violation(ConstraintKind kind, String constraint) {
                ConstraintViolationException cause = new ConstraintViolationException("violated",
                                new SQLException("violated", "23505"), "insert ...", kind, constraint);
                return new DataIntegrityViolationException("could not execute statement",
                                new PersistenceException(cause));
        }

        private static void expect(ResponseEntity<ApiErrorResponse> response, HttpStatus status, ErrorCode code) {
                assertThat(response.getStatusCode()).isEqualTo(status);
                assertThat(response.getBody()).isNotNull();
                assertThat(response.getBody().getCode()).isEqualTo(code);
                assertThat(response.getBody().getStatus()).isEqualTo(status.value());
                assertThat(response.getBody().getPath()).isEqualTo("/api/v1/test");
                assertThat(response.getBody().getTimestamp()).isNotNull();
        }

        @Test
        void appExceptionsKeepTheirStatusCodeAndField() {
                ResponseEntity<ApiErrorResponse> response = handler.handleAppException(new InvalidCursorException(),
                                request);

                expect(response, HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED);
                assertThat(response.getBody().getMessage()).isEqualTo("Invalid cursor");
                assertThat(response.getBody().getError()).isEqualTo("Invalid cursor");
                assertThat(response.getBody().getFieldErrors()).containsEntry("cursor", "Invalid cursor");
        }

        @Test
        void waitsAreSentAsRetryAfter() {
                ResponseEntity<ApiErrorResponse> limited = handler
                                .handleAppException(SuggestionLimitException.forUser(3, 120), request);
                ResponseEntity<ApiErrorResponse> unavailable = handler
                                .handleAppException(new SuggestionsUnavailableException(), request);

                assertThat(limited.getHeaders().getFirst("Retry-After")).isEqualTo("120");
                assertThat(unavailable.getHeaders().containsHeader("Retry-After")).isFalse();
        }

        @Test
        void knownUniqueConstraintsBecomeTheMatchingDuplicateError() {
                expect(handler.handleDataIntegrityViolation(
                                violation(ConstraintKind.UNIQUE, User.EMAIL_UNIQUE_CONSTRAINT),
                                request), HttpStatus.CONFLICT, ErrorCode.EMAIL_ALREADY_EXISTS);
                ResponseEntity<ApiErrorResponse> username = handler.handleDataIntegrityViolation(
                                violation(ConstraintKind.UNIQUE, User.USERNAME_UNIQUE_CONSTRAINT), request);
                expect(username, HttpStatus.CONFLICT, ErrorCode.USERNAME_ALREADY_EXISTS);
                assertThat(username.getBody().getFieldErrors()).containsKey("username");
        }

        @Test
        void otherUniqueAndForeignKeyViolationsAreConflicts() {
                expect(handler.handleDataIntegrityViolation(violation(ConstraintKind.UNIQUE, "uk_something_else"),
                                request),
                                HttpStatus.CONFLICT, ErrorCode.CONFLICT);
                expect(handler.handleDataIntegrityViolation(violation(ConstraintKind.FOREIGN_KEY, "fk_x"), request),
                                HttpStatus.CONFLICT, ErrorCode.CONFLICT);
        }

        @Test
        void otherDatabaseErrorsAre500WithoutDetails() {
                List<DataIntegrityViolationException> errors = List.of(
                                violation(ConstraintKind.CHECK, "ck_x"),
                                violation(ConstraintKind.NOT_NULL, "column_x"),
                                violation(ConstraintKind.OTHER, "ex_x"),
                                new DataIntegrityViolationException("no known cause"));

                for (DataIntegrityViolationException error : errors) {
                        ResponseEntity<ApiErrorResponse> response = handler.handleDataIntegrityViolation(error,
                                        request);

                        expect(response, HttpStatus.INTERNAL_SERVER_ERROR, ErrorCode.INTERNAL_SERVER_ERROR);
                        assertThat(response.getBody().getMessage())
                                        .isEqualTo("An unexpected error occurred. Please try again later.");
                }
        }

        /**
         * Characterization, expected behaviour needs clarification: the SCRUM-138 plan
         * (step 4) deletes this handler. Any
         * IllegalStateException is still reported as a duplicate email, and its
         * internal message reaches the client (SCRUM-181).
         */
        @Test
        void anyIllegalStateExceptionCurrentlyBecomesADuplicateEmail() {
                ResponseEntity<ApiErrorResponse> response = handler
                                .handleIllegalStateException(new IllegalStateException("internal detail"), request);

                expect(response, HttpStatus.CONFLICT, ErrorCode.EMAIL_ALREADY_EXISTS);
                assertThat(response.getBody().getMessage()).isEqualTo("internal detail");
        }

        @Test
        void valuesTheDatabaseRejectsAreBadRequests() {
                DataException cause = new DataException("value too long", new SQLException("too long", "22001"));

                ResponseEntity<ApiErrorResponse> response = handler
                                .handleDataIntegrityViolation(new DataIntegrityViolationException("x", cause), request);

                expect(response, HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED);
                assertThat(response.getBody().getFieldErrors()).isNull();
        }

        @Test
        void unreadableParametersKeepTheServerStatusWithoutItsMessage() {
                ResponseEntity<ApiErrorResponse> badEncoding = handler.handleUnreadableParameters(
                                new InvalidParameterException("Parameter [email] with value [%zz] has been ignored"),
                                request);
                ResponseEntity<ApiErrorResponse> tooLarge = handler.handleUnreadableParameters(
                                new InvalidParameterException("Use the maxPostSize attribute", 413), request);

                expect(badEncoding, HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST);
                expect(tooLarge, HttpStatus.CONTENT_TOO_LARGE, ErrorCode.BAD_REQUEST);
                assertThat(badEncoding.getBody().getMessage()).isEqualTo("The request parameters couldn't be read");
                assertThat(tooLarge.getBody().getMessage()).isEqualTo("The request parameters couldn't be read");
                assertThat(badEncoding.getBody().getFieldErrors()).isNull();
        }

        @Test
        void badCredentialsAreUnauthorizedWithAGenericMessage() {
                ResponseEntity<ApiErrorResponse> response = handler
                                .handleAuthenticationException(new BadCredentialsException("user anna not found"),
                                                request);

                expect(response, HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS);
                assertThat(response.getBody().getMessage()).isEqualTo("Invalid email or password");
        }

        @Test
        void unexpectedErrorsAre500WithoutDetails() {
                ResponseEntity<ApiErrorResponse> response = handler
                                .handleGeneralException(new NullPointerException("secret detail"), request);

                expect(response, HttpStatus.INTERNAL_SERVER_ERROR, ErrorCode.INTERNAL_SERVER_ERROR);
                assertThat(response.getBody().getMessage()).doesNotContain("secret");
        }
}
