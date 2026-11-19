package com.finotero.domain.dto.lead;

import java.time.OffsetDateTime;
import java.util.UUID;

public record LeadResponse(
        UUID id,
        UUID organizationId,
        String name,
        String companyName,
        String phone,
        String email,
        String source,
        UUID productId,
        String stage,
        UUID assignedToId,
        OffsetDateTime assignedAt,
        UUID assignedById,
        String note,
        OffsetDateTime nextAt,
        UUID convertedDealId,
        Long version,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
