package com.finotero.domain.dto.document;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record DocChecklistItemRequest(
        String entityType,
        String category,
        @NotBlank String docName,
        Integer sortOrder,
        Boolean isRequired,
        Boolean isActive,
        String scope,
        @Pattern(regexp = "pre|post", message = "Phase must be pre or post") String phase) {
}
