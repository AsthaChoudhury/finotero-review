package com.finotero.domain.dto.lender;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record LenderResponse(
        UUID id,
        UUID organizationId,
        String name,
        String spoc,
        String email,
        BigDecimal payoutPct,
        String agrStatus,
        String agreementText,
        LocalDate agrDate,
        Integer agrValidityM,
        OffsetDateTime approvedAt,
        OffsetDateTime sentAt,
        OffsetDateTime liveAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
