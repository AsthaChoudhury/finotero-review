package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.document.CompanyDocumentResponse;
import com.finotero.domain.dto.document.LenderDocumentResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.CompanyDocumentService;
import com.finotero.domain.service.LenderDocumentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class DocumentOverviewController {

    private final CompanyDocumentService companyDocumentService;
    private final LenderDocumentService lenderDocumentService;

    public DocumentOverviewController(CompanyDocumentService companyDocumentService,
            LenderDocumentService lenderDocumentService) {
        this.companyDocumentService = companyDocumentService;
        this.lenderDocumentService = lenderDocumentService;
    }

    @GetMapping("/api/v1/company-documents")
    public ResponseEntity<ApiResponse<List<CompanyDocumentResponse>>> getAllCompanyDocuments(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<CompanyDocumentResponse> documents = companyDocumentService
                .getDocumentsForOrganization(currentUser.getOrganizationId(), currentUser.getId(),
                        currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(documents, "Company documents retrieved successfully"));
    }

    @GetMapping("/api/v1/lender-documents")
    public ResponseEntity<ApiResponse<List<LenderDocumentResponse>>> getAllLenderDocuments(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<LenderDocumentResponse> documents = lenderDocumentService
                .getDocumentsForOrganization(currentUser.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(documents, "Lender documents retrieved successfully"));
    }
}
