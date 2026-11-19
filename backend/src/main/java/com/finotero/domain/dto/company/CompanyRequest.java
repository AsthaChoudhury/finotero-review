package com.finotero.domain.dto.company;

import com.finotero.domain.enums.EntityType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CompanyRequest(
        @NotBlank(message = "Company name is required") String name,

        @NotNull(message = "Entity type is required") EntityType entityType,

        @Email(message = "Invalid email format") String contactEmail,

        String contactPhone) {
}
