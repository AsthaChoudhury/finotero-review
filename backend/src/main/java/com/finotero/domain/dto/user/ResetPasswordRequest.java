package com.finotero.domain.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResetPasswordRequest(
        @NotBlank(message = "Temporary password is required")
        @Size(min = 8, message = "Use at least 8 characters")
        @Size(max = 72, message = "Use at most 72 characters") String temporaryPassword) {
}
