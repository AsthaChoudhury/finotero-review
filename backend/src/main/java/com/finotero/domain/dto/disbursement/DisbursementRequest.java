package com.finotero.domain.dto.disbursement;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DisbursementRequest(
        @NotNull(message = "Date is required") LocalDate disbursedOn,
        @NotNull(message = "Amount is required") @DecimalMin(value = "0.01", message = "Amount must be positive") BigDecimal amount,
        String reference) {
}
