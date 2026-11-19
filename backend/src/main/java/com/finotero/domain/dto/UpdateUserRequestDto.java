package com.finotero.domain.dto;

import com.finotero.domain.enums.UserRole;
import com.finotero.domain.enums.UserStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UpdateUserRequestDto(
                @NotBlank String fullName,
                @NotNull UserRole role,
                @NotNull UserStatus status) {
}