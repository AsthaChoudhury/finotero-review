package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.importing.*;
import com.finotero.domain.enums.ImportRowStatus;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.ImportService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/imports")
@PreAuthorize("hasRole('ADMIN')")
public class ImportController {

    private final ImportService importService;

    public ImportController(ImportService importService) {
        this.importService = importService;
    }

    @PostMapping(value = "/preview", consumes = "multipart/form-data")
    public ResponseEntity<ApiResponse<ImportBatchResponse>> preview(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal UserPrincipal currentUser) throws IOException {
        ImportBatchResponse batch = importService.preview(currentUser.getOrganizationId(), currentUser.getId(),
                file.getOriginalFilename(), file.getInputStream());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(batch, "Workbook parsed"));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<ImportBatchResponse>>> listBatches(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(importService.listBatches(currentUser.getOrganizationId()),
                "Import batches retrieved"));
    }

    @GetMapping("/{batchId}")
    public ResponseEntity<ApiResponse<ImportBatchResponse>> getBatch(
            @PathVariable UUID batchId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(
                importService.getBatch(batchId, currentUser.getOrganizationId()), "Import batch retrieved"));
    }

    @GetMapping("/{batchId}/rows")
    public ResponseEntity<ApiResponse<List<ImportRowResponse>>> listRows(
            @PathVariable UUID batchId,
            @RequestParam(required = false) ImportRowStatus status,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(
                importService.listRows(batchId, currentUser.getOrganizationId(), status), "Import rows retrieved"));
    }

    @PatchMapping("/{batchId}/rows/{rowId}")
    public ResponseEntity<ApiResponse<ImportRowResponse>> resolveRow(
            @PathVariable UUID batchId,
            @PathVariable UUID rowId,
            @Valid @RequestBody ImportRowResolutionRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        ImportRowResponse row = importService.resolveRow(batchId, rowId, currentUser.getOrganizationId(), request);
        return ResponseEntity.ok(ApiResponse.success(row, "Row resolution saved"));
    }

    @PostMapping("/{batchId}/commit")
    public ResponseEntity<ApiResponse<ImportCommitResponse>> commit(
            @PathVariable UUID batchId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        ImportCommitResponse result = importService.commit(batchId, currentUser.getOrganizationId(),
                currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(result, "Import committed"));
    }

    @DeleteMapping("/{batchId}")
    public ResponseEntity<ApiResponse<Void>> discard(
            @PathVariable UUID batchId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        importService.discard(batchId, currentUser.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(null, "Import batch discarded"));
    }
}
