package com.mdzvtt.shmap.user.dto;

import com.mdzvtt.shmap.user.UserIdentifiers;
import com.mdzvtt.shmap.user.UserNames;
import com.mdzvtt.shmap.validation.NoControlCharacters;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @Pattern(regexp = ".*\\S.*", flags = Pattern.Flag.DOTALL, message = "First name is required") @Size(max = UserNames.MAX_LENGTH, message = "First name must be at most {max} characters") @NoControlCharacters(message = "First name contains characters that aren't allowed") String firstName,

        @Pattern(regexp = ".*\\S.*", flags = Pattern.Flag.DOTALL, message = "Last name is required") @Size(max = UserNames.MAX_LENGTH, message = "Last name must be at most {max} characters") @NoControlCharacters(message = "Last name contains characters that aren't allowed") String lastName,

        @Size(min = 3, max = 30, message = "Username must be between 3 and 30 characters") @Pattern(regexp = "^[a-z0-9_.-]+$", message = "Username can only contain letters, numbers, underscores, dots, or hyphens") String username,

        @Size(max = 160, message = "Bio must be at most 160 characters") @NoControlCharacters(multiline = true, message = "Bio contains characters that aren't allowed") String bio,

        Boolean privateAccount,

        Boolean friendsListHidden) {

    public UpdateProfileRequest {
        firstName = strip(firstName);
        lastName = strip(lastName);
        username = UserIdentifiers.normalizeUsername(username);
        bio = strip(bio);
    }

    private static String strip(String value) {
        return value == null ? null : value.strip();
    }
}
