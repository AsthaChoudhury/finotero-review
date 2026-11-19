package com.finotero.domain.dto.deal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record DealResponse(
        UUID id,
        UUID organizationId,
        UUID companyId,
        String companyName,
        UUID existingLenderId,
        BigDecimal amountRequested,
        UUID productId,
        String referrer,
        LocalDate renewalDate,
        String remarks,
        String driveFolderId,
        String driveFolderUrl,
        UUID assignedToId,
        OffsetDateTime assignedAt,
        UUID assignedById,
        LocalDate mandateDate,
        String renewalStatus,
        String cadence,
        OffsetDateTime lastStatusAt,
        String mandateStatus,
        BigDecimal mandateFeePct,
        Integer mandateValidityMonths,
        BigDecimal mandateMinFee,
        String mandateTrigger,
        String mandateExclusive,
        String mandateText,
        OffsetDateTime mandateApprovedAt,
        OffsetDateTime mandateSentAt,
        OffsetDateTime mandateFwdAt,
        Long version,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
