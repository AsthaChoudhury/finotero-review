package com.finotero.domain.dto.application;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateApplicationRequestDto(
                @NotNull UUID dealId,
                @NotNull UUID lenderId,
                @NotNull UUID productId,
                @DecimalMin("0.00") BigDecimal loggedAmount,
                String lenderRemarks,
                String nextAction,
                LocalDate nextActionDate) {
}
