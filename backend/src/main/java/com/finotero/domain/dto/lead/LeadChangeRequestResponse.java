package com.finotero.domain.dto.lead;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public record LeadChangeRequestResponse(
        UUID id,
        UUID leadId,
        UUID requestedById,
        OffsetDateTime requestedAt,
        Map<String, ChangeEntry> changes,
        String reason,
        String status,
        UUID decidedById,
        OffsetDateTime decidedAt) {

    public record ChangeEntry(String from, String to) {
    }
}
