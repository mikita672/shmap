package com.mdzvtt.shmap.user.dto;

import com.mdzvtt.shmap.user.UserIdentifiers;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangeEmailRequest(
        @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") @Size(max = 254, message = "Email must be at most 254 characters") String email) {

    public ChangeEmailRequest {
        email = UserIdentifiers.normalizeEmail(email);
    }
}
