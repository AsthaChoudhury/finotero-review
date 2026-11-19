package com.finotero.domain.dto.document;

import java.util.UUID;

public record DocChecklistItemResponse(
        UUID id,
        String scope,
        String entityType,
        String category,
        String docName,
        Integer sortOrder,
        Boolean isRequired,
        Boolean isActive,
        String phase) {
}
