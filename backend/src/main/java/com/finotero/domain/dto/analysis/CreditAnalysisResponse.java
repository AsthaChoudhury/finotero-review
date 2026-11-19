package com.finotero.domain.dto.analysis;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CreditAnalysisResponse(
        UUID id,
        String name,
        UUID dealId,
        UUID companyId,
        JsonNode parsedData,
        JsonNode computed,
        JsonNode insights,
        Integer badCount,
        Integer warnCount,
        UUID createdById,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
