package com.finotero.domain.dto.lender;

import jakarta.validation.constraints.Email;

public record LenderContactRequest(
        String spoc,
        @Email(message = "Invalid email format") String email) {
}
