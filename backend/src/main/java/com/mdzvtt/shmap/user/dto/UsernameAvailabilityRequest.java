package com.mdzvtt.shmap.user.dto;

import com.mdzvtt.shmap.user.UserIdentifiers;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UsernameAvailabilityRequest(
        @NotBlank(message = "Username is required") @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters") @Pattern(regexp = "^[a-z0-9_.-]+$", message = "Username can only contain letters, numbers, underscores, dots, or hyphens") String username) {

    public UsernameAvailabilityRequest {
        username = UserIdentifiers.normalizeUsername(username);
    }
}
