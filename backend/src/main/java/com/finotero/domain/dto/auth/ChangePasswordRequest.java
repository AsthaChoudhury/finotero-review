package com.finotero.domain.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
        @NotBlank(message = "Current password is required") String currentPassword,

        @NotBlank(message = "New password is required")
        @Size(min = 8, message = "Use at least 8 characters")
        @Size(max = 72, message = "Use at most 72 characters") String newPassword) {
}
