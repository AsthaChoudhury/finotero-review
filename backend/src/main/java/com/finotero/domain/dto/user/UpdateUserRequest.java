package com.finotero.domain.dto.user;

import com.finotero.domain.enums.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UpdateUserRequest(
        @NotBlank(message = "Name is required") String name,
        @NotNull(message = "Role is required") UserRole role,
        @NotNull(message = "Active flag is required") Boolean isActive) {
}
