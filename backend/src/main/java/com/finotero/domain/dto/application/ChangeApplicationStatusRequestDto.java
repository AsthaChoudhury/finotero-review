package com.finotero.domain.dto.application;

import com.finotero.domain.enums.ApplicationStatus;
import jakarta.validation.constraints.NotNull;

public record ChangeApplicationStatusRequestDto(
        @NotNull ApplicationStatus newStatus,
        String reason) {
}