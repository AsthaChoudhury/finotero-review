package com.finotero.domain.controller;

import com.finotero.domain.dto.*;
import com.finotero.domain.dto.application.*;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.ApplicationService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({ "/api/v1/applications", "/api/applications" })
public class ApplicationController {

    private final ApplicationService applicationService;

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Page<ApplicationResponseDto>>> getApplications(
            @RequestParam(required = false) ApplicationStatus status,
            Pageable pageable,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(applicationService.getApplications(principal.getOrganizationId(),
                status, pageable, principal.getId(), isAdmin(principal)), "Applications retrieved successfully"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ApplicationResponseDto>> getApplicationById(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(applicationService.getApplicationById(id,
                principal.getOrganizationId(), principal.getId(), isAdmin(principal)), "Application retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ApplicationResponseDto>> createApplication(
            @Valid @RequestBody CreateApplicationRequestDto dto,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                applicationService.createApplication(dto, principal.getOrganizationId(), principal.getId(),
                        isAdmin(principal)),
                "Application created successfully"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ApplicationResponseDto>> updateApplication(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateApplicationRequestDto dto,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(applicationService.updateApplication(id, dto,
                principal.getOrganizationId(), principal.getId(), isAdmin(principal)), "Application updated successfully"));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<ApplicationResponseDto>> changeStatus(
            @PathVariable UUID id,
            @Valid @RequestBody ChangeApplicationStatusRequestDto dto,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(applicationService.changeStatus(id, dto,
                principal.getOrganizationId(), principal.getId(), isAdmin(principal)), "Stage changed successfully"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteApplication(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal) {
        applicationService.deleteApplication(id, principal.getOrganizationId(), principal.getId(),
                isAdmin(principal));
        return ResponseEntity.ok(ApiResponse.success(null, "Application deleted successfully"));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<ApiResponse<List<StageHistoryResponseDto>>> getStageHistory(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(applicationService.getStageHistory(id,
                principal.getOrganizationId(), principal.getId(), isAdmin(principal)), "Stage history retrieved successfully"));
    }

    private boolean isAdmin(UserPrincipal principal) {
        return principal.getRole() == UserRole.ADMIN;
    }
}
