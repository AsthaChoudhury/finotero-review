package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.deal.DealRequest;
import com.finotero.domain.dto.deal.DealResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.DealService;
import com.finotero.domain.service.drive.DealDriveService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/deals")
public class DealController {

    private final DealService dealService;
    private final DealDriveService dealDriveService;

    public DealController(DealService dealService, DealDriveService dealDriveService) {
        this.dealService = dealService;
        this.dealDriveService = dealDriveService;
    }

    @GetMapping("/drive/status")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> driveStatus() {
        return ResponseEntity.ok(ApiResponse.success(Map.of("enabled", dealDriveService.isEnabled()),
                "Drive status"));
    }

    @PostMapping("/drive/sync")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> syncDrive(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        if (!dealDriveService.isEnabled()) {
            throw new BadRequestException("Google Drive isn't connected yet");
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("updated", dealDriveService.syncNow(currentUser.getOrganizationId())), "Drive checked"));
    }

    @PostMapping("/{id}/drive-folder")
    public ResponseEntity<ApiResponse<DealResponse>> ensureDriveFolder(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        UUID orgId = currentUser.getOrganizationId();
        dealDriveService.ensureFolders(id, orgId, currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(
                dealService.getDealById(id, orgId, currentUser.getId(), isAdmin(currentUser)), "Drive folder ready"));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<DealResponse>>> getAllDeals(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<DealResponse> deals = dealService.getAllDeals(currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(deals, "Deals retrieved successfully"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<DealResponse>> getDealById(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DealResponse deal = dealService.getDealById(id, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(deal, "Deal retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<DealResponse>> createDeal(
            @Valid @RequestBody DealRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DealResponse deal = dealService.createDeal(request, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(deal, "Deal created successfully"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<DealResponse>> updateDeal(
            @PathVariable UUID id,
            @Valid @RequestBody DealRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        DealResponse deal = dealService.updateDeal(id, request, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(deal, "Deal updated successfully"));
    }

    @PostMapping("/{id}/claim")
    public ResponseEntity<ApiResponse<DealResponse>> claimDeal(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(dealService.claimDeal(id, currentUser.getOrganizationId(),
                currentUser.getId(), isAdmin(currentUser)), "Deal claimed"));
    }

    @PostMapping("/{id}/release")
    public ResponseEntity<ApiResponse<DealResponse>> releaseDeal(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(dealService.releaseDeal(id, currentUser.getOrganizationId(),
                currentUser.getId(), isAdmin(currentUser)), "Deal released"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteDeal(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        dealService.softDeleteDeal(id, currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(null, "Deal deleted successfully"));
    }

    private boolean isAdmin(UserPrincipal currentUser) {
        return currentUser.getRole() == UserRole.ADMIN;
    }
}
