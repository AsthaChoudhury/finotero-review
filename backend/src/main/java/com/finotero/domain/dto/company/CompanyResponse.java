package com.finotero.domain.dto.company;

import com.finotero.domain.enums.EntityType;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CompanyResponse(
        UUID id,
        UUID organizationId,
        String name,
        EntityType entityType,
        String contactEmail,
        String contactPhone,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
