package com.finotero.domain.dto.user;

import com.finotero.domain.enums.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank(message = "Name is required") String name,
        @NotBlank(message = "Email is required") @Email(message = "Invalid email format") String email,
        @NotNull(message = "Role is required") UserRole role,
        @NotBlank(message = "Temporary password is required")
        @Size(min = 8, message = "Use at least 8 characters")
        @Size(max = 72, message = "Use at most 72 characters") String temporaryPassword) {
}
