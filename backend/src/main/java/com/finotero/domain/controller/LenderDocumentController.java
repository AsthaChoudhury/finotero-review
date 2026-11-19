package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.document.LenderDocumentRequest;
import com.finotero.domain.dto.document.LenderDocumentResponse;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.LenderDocumentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/lenders/{lenderId}/documents")
public class LenderDocumentController {

    private final LenderDocumentService lenderDocumentService;

    public LenderDocumentController(LenderDocumentService lenderDocumentService) {
        this.lenderDocumentService = lenderDocumentService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<LenderDocumentResponse>>> getDocumentsForLender(
            @PathVariable UUID lenderId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<LenderDocumentResponse> documents = lenderDocumentService.getDocumentsForLender(lenderId,
                currentUser.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(documents, "Lender documents retrieved successfully"));
    }

    @PutMapping("/{checklistItemId}")
    public ResponseEntity<ApiResponse<LenderDocumentResponse>> upsertDocument(
            @PathVariable UUID lenderId,
            @PathVariable UUID checklistItemId,
            @Valid @RequestBody LenderDocumentRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LenderDocumentResponse document = lenderDocumentService.upsertDocument(lenderId, checklistItemId, request,
                currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(document, "Lender document saved successfully"));
    }
}
