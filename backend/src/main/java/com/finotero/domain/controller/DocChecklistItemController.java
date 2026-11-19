package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.document.DocChecklistItemRequest;
import com.finotero.domain.dto.document.DocChecklistItemResponse;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.DocChecklistItemService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/doc-checklist-items")
public class DocChecklistItemController {

    private final DocChecklistItemService checklistItemService;

    public DocChecklistItemController(DocChecklistItemService checklistItemService) {
        this.checklistItemService = checklistItemService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<DocChecklistItemResponse>>> getChecklistItems(
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String scope,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<DocChecklistItemResponse> items = checklistItemService.getChecklistItems(
                currentUser.getOrganizationId(), entityType, scope);
        return ResponseEntity.ok(ApiResponse.success(items, "Checklist items retrieved successfully"));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<DocChecklistItemResponse>> createChecklistItem(
            @Valid @RequestBody DocChecklistItemRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DocChecklistItemResponse item = checklistItemService.createChecklistItem(request,
                currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(item, "Checklist item created successfully"));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<DocChecklistItemResponse>> updateChecklistItem(
            @PathVariable UUID id,
            @Valid @RequestBody DocChecklistItemRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DocChecklistItemResponse item = checklistItemService.updateChecklistItem(id, request,
                currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(item, "Checklist item updated successfully"));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deactivateChecklistItem(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        checklistItemService.deactivateChecklistItem(id, currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(null, "Checklist item deactivated successfully"));
    }
}
