package com.finotero.domain.service;

import com.finotero.domain.dto.document.CompanyDocumentRequest;
import com.finotero.domain.dto.document.CompanyDocumentResponse;

import java.util.List;
import java.util.UUID;

public interface CompanyDocumentService {

    List<CompanyDocumentResponse> getDocumentsForCompany(UUID companyId, UUID orgId, UUID userId, boolean isAdmin);

    List<CompanyDocumentResponse> getDocumentsForOrganization(UUID orgId, UUID userId, boolean isAdmin);

    CompanyDocumentResponse upsertDocument(UUID companyId, UUID checklistItemId, CompanyDocumentRequest request,
            UUID orgId, UUID userId, boolean isAdmin);
}
