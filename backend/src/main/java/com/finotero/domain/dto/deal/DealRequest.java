package com.finotero.domain.dto.deal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record DealRequest(
        @NotNull(message = "Company is required") UUID companyId,

        UUID existingLenderId,
        @DecimalMin(value = "0", message = "Amount can't be negative") BigDecimal amountRequested,
        UUID productId,
        String referrer,
        LocalDate renewalDate,
        String remarks,
        UUID assignedToId,
        LocalDate mandateDate,

        @Pattern(regexp = "Due|Under discussion|Applied|Renewed|Dropped",
                message = "Invalid renewal status") String renewalStatus,
        @Pattern(regexp = "3day|weekly|fortnight|monthly|off", message = "Invalid cadence") String cadence,
        OffsetDateTime lastStatusAt,

        @Pattern(regexp = "pending|drafted|sent|signed", message = "Invalid mandate status") String mandateStatus,
        @DecimalMin(value = "0", message = "Mandate fee is a percentage (0-100)")
        @DecimalMax(value = "100", message = "Mandate fee is a percentage (0-100)") BigDecimal mandateFeePct,
        @PositiveOrZero(message = "Validity can't be negative") Integer mandateValidityMonths,
        @DecimalMin(value = "0", message = "Minimum fee can't be negative") BigDecimal mandateMinFee,

        @Pattern(regexp = "disbursement|sanction", message = "Invalid mandate trigger") String mandateTrigger,

        @Pattern(regexp = "Non-exclusive|Exclusive", message = "Invalid mandate exclusivity") String mandateExclusive,

        String mandateText,
        OffsetDateTime mandateApprovedAt,
        OffsetDateTime mandateSentAt,
        OffsetDateTime mandateFwdAt) {
}
