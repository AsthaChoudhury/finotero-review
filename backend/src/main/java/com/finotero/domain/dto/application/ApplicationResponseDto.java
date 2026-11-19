package com.finotero.domain.dto.application;

import com.finotero.domain.enums.ApplicationStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ApplicationResponseDto(
                UUID id,
                UUID dealId,
                UUID companyId,
                String companyName,
                UUID lenderId,
                String lenderName,
                UUID productId,
                String productName,
                ApplicationStatus status,
                OffsetDateTime stageAt,
                LocalDate loginDate,
                BigDecimal loggedAmount,
                BigDecimal sanctionedAmount,
                LocalDate outcomeDate,
                String lenderRemarks,
                String nextAction,
                LocalDate nextActionDate,
                LocalDate snoozeUntil,
                OffsetDateTime createdAt,
                OffsetDateTime updatedAt,
                ApplicationStatus holdFromStatus) {
}
