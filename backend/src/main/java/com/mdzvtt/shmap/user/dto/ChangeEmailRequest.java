package com.mdzvtt.shmap.user.dto;

import com.mdzvtt.shmap.user.UserIdentifiers;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record ChangeEmailRequest(
        @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email) {

    public ChangeEmailRequest {
        email = UserIdentifiers.normalizeEmail(email);
    }
}
