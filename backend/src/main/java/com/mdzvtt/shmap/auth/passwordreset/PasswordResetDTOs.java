package com.mdzvtt.shmap.auth.passwordreset;

import com.mdzvtt.shmap.user.UserIdentifiers;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public class PasswordResetDTOs {

    @Data
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    public static class MessageResponse {
        private boolean success;
        private String message;

        public static MessageResponse of(String message) {
            return new MessageResponse(true, message);
        }
    }

    public record ForgotPasswordRequest(
            @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email) {

        public ForgotPasswordRequest {
            email = UserIdentifiers.normalizeEmail(email);
        }
    }

    public record VerifyOtpRequest(
            @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email,

            @NotBlank(message = "Verification code is required") @Pattern(regexp = "^[0-9]{6}$", message = "Verification code must be 6 digits") String otp) {

        public VerifyOtpRequest {
            email = UserIdentifiers.normalizeEmail(email);
        }
    }

    public record ResetPasswordRequest(
            @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email,

            @NotBlank(message = "Verification code is required") @Pattern(regexp = "^[0-9]{6}$", message = "Verification code must be 6 digits") String otp,

            @NotBlank(message = "Password is required") @Size(min = 8, message = "Password must be at least 8 characters") String newPassword) {

        public ResetPasswordRequest {
            email = UserIdentifiers.normalizeEmail(email);
        }
    }
}
