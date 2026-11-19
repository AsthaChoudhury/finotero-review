package com.finotero.domain.dto.document;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CompanyDocumentResponse(
        UUID id,
        UUID companyId,
        UUID checklistItemId,
        String docName,
        String category,
        String status,
        String source,
        String driveFileId,
        String driveFileUrl,
        OffsetDateTime updatedAt,
        UUID updatedById) {
}
