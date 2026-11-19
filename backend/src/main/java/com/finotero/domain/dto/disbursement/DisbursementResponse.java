package com.finotero.domain.dto.disbursement;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record DisbursementResponse(
        UUID id,
        UUID applicationId,
        LocalDate disbursedOn,
        BigDecimal amount,
        String reference,
        UUID createdBy,
        OffsetDateTime createdAt) {
}
