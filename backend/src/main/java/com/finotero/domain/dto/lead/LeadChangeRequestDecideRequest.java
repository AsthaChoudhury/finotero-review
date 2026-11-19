package com.finotero.domain.dto.lead;

import jakarta.validation.constraints.NotNull;

public record LeadChangeRequestDecideRequest(@NotNull Boolean approve) {
}
