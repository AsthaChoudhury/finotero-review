package com.finotero.domain.dto.lead;

import com.finotero.domain.enums.EntityType;
import jakarta.validation.constraints.NotNull;

public record ConvertLeadRequest(
        @NotNull(message = "Entity type is required") EntityType entityType) {
}
