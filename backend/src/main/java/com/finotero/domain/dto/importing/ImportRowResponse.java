package com.finotero.domain.dto.importing;

import com.finotero.domain.enums.ImportRowStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record ImportRowResponse(
        UUID id,
        String sheetName,
        int rowNumber,

        String companyNameRaw,
        UUID matchedCompanyId,
        String matchedCompanyName,

        String dealGroupKey,
        UUID matchedDealId,

        String lenderRaw,
        UUID matchedLenderId,
        String matchedLenderName,

        String productRaw,
        UUID matchedProductId,
        String matchedProductName,

        String statusRaw,
        String mappedStatus,

        BigDecimal amountRequested,
        BigDecimal loggedAmount,
        BigDecimal sanctionedAmount,

        LocalDate loginDate,
        LocalDate outcomeDate,
        String nextAction,
        LocalDate nextActionDate,
        String remarks,

        String assignedRaw,
        UUID matchedAssignedUserId,
        String matchedAssignedUserName,

        ImportRowStatus rowStatus,
        List<ImportIssue> issues,

        ImportRowResolutionRequest resolution) {
}
