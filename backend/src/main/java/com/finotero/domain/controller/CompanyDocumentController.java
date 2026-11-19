package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.document.CompanyDocumentRequest;
import com.finotero.domain.dto.document.CompanyDocumentResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.CompanyDocumentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/companies/{companyId}/documents")
public class CompanyDocumentController {

    private final CompanyDocumentService companyDocumentService;

    public CompanyDocumentController(CompanyDocumentService companyDocumentService) {
        this.companyDocumentService = companyDocumentService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<CompanyDocumentResponse>>> getDocumentsForCompany(
            @PathVariable UUID companyId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<CompanyDocumentResponse> documents = companyDocumentService.getDocumentsForCompany(companyId,
                currentUser.getOrganizationId(), currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(documents, "Company documents retrieved successfully"));
    }

    @PutMapping("/{checklistItemId}")
    public ResponseEntity<ApiResponse<CompanyDocumentResponse>> upsertDocument(
            @PathVariable UUID companyId,
            @PathVariable UUID checklistItemId,
            @Valid @RequestBody CompanyDocumentRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        CompanyDocumentResponse document = companyDocumentService.upsertDocument(companyId, checklistItemId, request,
                currentUser.getOrganizationId(), currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(document, "Company document saved successfully"));
    }
}
