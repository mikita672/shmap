package com.mdzvtt.shmap.auth;

import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.validation.PasswordLength;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "First name is required") @Size(max = 50, message = "First name must be at most 50 characters") String firstname,

        @NotBlank(message = "Last name is required") String lastname,

        @NotBlank(message = "Username is required") @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters") @Pattern(regexp = "^[a-z0-9_.-]+$", message = "Username can only contain letters, numbers, underscores, dots, or hyphens") String username,

        @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") String email,

        @NotBlank(message = "Password is required") @PasswordLength String password) {

    public RegisterRequest {
        username = UserIdentifiers.normalizeUsername(username);
        email = UserIdentifiers.normalizeEmail(email);
    }
}
