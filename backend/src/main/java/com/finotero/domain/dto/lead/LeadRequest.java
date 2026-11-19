package com.finotero.domain.dto.lead;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

import java.time.OffsetDateTime;
import java.util.UUID;

public record LeadRequest(
        @NotBlank String name,
        String companyName,
        String phone,
        @Email(message = "Invalid email format") String email,
        String source,
        UUID productId,
        String stage,
        UUID assignedToId,
        String note,
        OffsetDateTime nextAt,
        UUID convertedDealId) {
}
