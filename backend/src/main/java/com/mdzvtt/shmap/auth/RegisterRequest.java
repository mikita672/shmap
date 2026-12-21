package com.mdzvtt.shmap.auth;

import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserNames;
import com.mdzvtt.shmap.validation.NoControlCharacters;
import com.mdzvtt.shmap.validation.PasswordLength;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "First name is required") @Size(max = UserNames.MAX_LENGTH, message = "First name must be at most {max} characters") @NoControlCharacters(message = "First name contains characters that aren't allowed") String firstname,

        @NotBlank(message = "Last name is required") @Size(max = UserNames.MAX_LENGTH, message = "Last name must be at most {max} characters") @NoControlCharacters(message = "Last name contains characters that aren't allowed") String lastname,

        @NotBlank(message = "Username is required") @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters") @Pattern(regexp = "^[a-z0-9_.-]+$", message = "Username can only contain letters, numbers, underscores, dots, or hyphens") String username,

        @NotBlank(message = "Email is required") @Email(message = "Please provide a valid email address") @Size(max = 254, message = "Email must be at most 254 characters") String email,

        @NotBlank(message = "Password is required") @PasswordLength String password) {

    public RegisterRequest {
        firstname = firstname == null ? null : firstname.strip();
        lastname = lastname == null ? null : lastname.strip();
        username = UserIdentifiers.normalizeUsername(username);
        email = UserIdentifiers.normalizeEmail(email);
    }
}
