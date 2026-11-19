package com.finotero.domain.dto.importing;

import java.util.List;
import java.util.UUID;

public record ImportCommitResponse(
        UUID batchId,
        int companiesCreated,
        int dealsCreated,
        int applicationsCreated,
        int lendersCreated,
        int productsCreated,
        int leadsCreated,
        int rowsSkipped,
        List<SkippedRow> skipped) {

    public record SkippedRow(UUID rowId, int rowNumber, String sheetName, String reason) {
    }
}
