package com.finotero.domain.dto.lender;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record LenderRequest(
        @NotBlank(message = "Lender name is required") String name,

        String spoc,

        @Email(message = "Invalid email format") String email,

        @DecimalMin(value = "0", message = "Payout is a percentage (0-100)")
        @DecimalMax(value = "100", message = "Payout is a percentage (0-100)") BigDecimal payoutPct,

        @Pattern(regexp = "pending|drafted|sent|signed|live", message = "Invalid agreement status") String agrStatus,

        String agreementText,
        LocalDate agrDate,
        @PositiveOrZero(message = "Validity can't be negative") Integer agrValidityM,
        OffsetDateTime approvedAt,
        OffsetDateTime sentAt,
        OffsetDateTime liveAt) {
}
