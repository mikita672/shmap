package com.mdzvtt.shmap.auth;

import com.mdzvtt.shmap.user.UserIdentifiers;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record AuthenticationRequest(
        @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email,

        @NotBlank(message = "Password is required") String password) {

    public AuthenticationRequest {
        email = UserIdentifiers.normalizeEmail(email);
    }
}
