package com.finotero.domain.dto.importing;

import com.finotero.domain.enums.ImportBatchStatus;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ImportBatchResponse(
        UUID id,
        String sourceFilename,
        ImportBatchStatus status,
        int totalRows,
        int readyRows,
        int reviewRows,
        int errorRows,
        int createdRows,
        int skippedRows,
        OffsetDateTime createdAt,
        OffsetDateTime committedAt) {
}
