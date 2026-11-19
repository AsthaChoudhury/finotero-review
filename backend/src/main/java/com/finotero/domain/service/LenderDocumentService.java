package com.finotero.domain.service;

import com.finotero.domain.dto.document.LenderDocumentRequest;
import com.finotero.domain.dto.document.LenderDocumentResponse;

import java.util.List;
import java.util.UUID;

public interface LenderDocumentService {

    List<LenderDocumentResponse> getDocumentsForLender(UUID lenderId, UUID orgId);

    List<LenderDocumentResponse> getDocumentsForOrganization(UUID orgId);

    LenderDocumentResponse upsertDocument(UUID lenderId, UUID checklistItemId, LenderDocumentRequest request,
            UUID orgId, UUID userId);
}
