package com.finotero.domain.service;

import com.finotero.domain.dto.importing.ImportBatchResponse;
import com.finotero.domain.dto.importing.ImportCommitResponse;
import com.finotero.domain.dto.importing.ImportRowResolutionRequest;
import com.finotero.domain.dto.importing.ImportRowResponse;
import com.finotero.domain.enums.ImportRowStatus;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;

public interface ImportService {

    ImportBatchResponse preview(UUID orgId, UUID userId, String filename, InputStream fileStream) throws IOException;

    List<ImportBatchResponse> listBatches(UUID orgId);

    ImportBatchResponse getBatch(UUID batchId, UUID orgId);

    List<ImportRowResponse> listRows(UUID batchId, UUID orgId, ImportRowStatus statusFilter);

    ImportRowResponse resolveRow(UUID batchId, UUID rowId, UUID orgId, ImportRowResolutionRequest request);

    ImportCommitResponse commit(UUID batchId, UUID orgId, UUID userId);

    void discard(UUID batchId, UUID orgId);
}
