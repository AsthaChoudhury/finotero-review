package com.finotero.domain.controller;

import com.finotero.domain.dto.settings.WorkspaceSettingsRequest;
import com.finotero.domain.dto.settings.WorkspaceSettingsResponse;
import com.finotero.domain.service.WorkspaceSettingsService;
import org.springframework.security.access.prepost.PreAuthorize;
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
@RequestMapping("/api/v1/settings")
public class WorkspaceSettingsController {

    private final WorkspaceSettingsService settingsService;

    public WorkspaceSettingsController(WorkspaceSettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<WorkspaceSettingsResponse>> getSettings(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(settingsService.getSettings(currentUser.getOrganizationId()),
                "Settings retrieved successfully"));
    }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<WorkspaceSettingsResponse>> updateSettings(
            @Valid @RequestBody WorkspaceSettingsRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(
                settingsService.updateSettings(request, currentUser.getOrganizationId()), "Settings saved"));
    }
}
