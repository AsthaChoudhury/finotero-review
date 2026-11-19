package com.finotero.domain.dto.communication;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CommunicationResponse(
        UUID id,
        String channel,
        String kind,
        UUID companyId,
        UUID dealId,
        UUID applicationId,
        UUID lenderId,
        String recipient,
        String subject,
        String body,
        UUID createdBy,
        OffsetDateTime createdAt) {
}
