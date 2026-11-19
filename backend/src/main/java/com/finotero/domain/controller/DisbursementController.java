package com.finotero.domain.controller;

import com.finotero.domain.dto.disbursement.DisbursementRequest;
import com.finotero.domain.dto.disbursement.DisbursementResponse;
import com.finotero.domain.service.DisbursementService;
import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class DisbursementController {

    private final DisbursementService disbursementService;

    public DisbursementController(DisbursementService disbursementService) {
        this.disbursementService = disbursementService;
    }

    @GetMapping("/disbursements")
    public ResponseEntity<ApiResponse<List<DisbursementResponse>>> getDisbursements(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(disbursementService.getDisbursements(
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser)),
                "Disbursements retrieved successfully"));
    }

    @PostMapping("/applications/{applicationId}/disbursements")
    public ResponseEntity<ApiResponse<DisbursementResponse>> addDisbursement(
            @PathVariable UUID applicationId,
            @Valid @RequestBody DisbursementRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DisbursementResponse d = disbursementService.addDisbursement(applicationId, request,
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(d, "Disbursement recorded"));
    }

    @DeleteMapping("/disbursements/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteDisbursement(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        disbursementService.deleteDisbursement(id, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(null, "Disbursement removed"));
    }

    private boolean isAdmin(UserPrincipal principal) {
        return principal.getRole() == UserRole.ADMIN;
    }
}
