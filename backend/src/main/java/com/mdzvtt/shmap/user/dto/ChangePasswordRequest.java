package com.mdzvtt.shmap.user.dto;

import com.mdzvtt.shmap.validation.PasswordLength;
import jakarta.validation.constraints.NotBlank;

public record ChangePasswordRequest(
                @NotBlank(message = "Current password is required") String currentPassword,

                @NotBlank(message = "New password is required") @PasswordLength String newPassword) {
}
