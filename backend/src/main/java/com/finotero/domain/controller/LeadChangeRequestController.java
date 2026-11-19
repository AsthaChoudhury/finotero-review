package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.lead.LeadChangeRequestCreateRequest;
import com.finotero.domain.dto.lead.LeadChangeRequestDecideRequest;
import com.finotero.domain.dto.lead.LeadChangeRequestResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.LeadChangeRequestService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class LeadChangeRequestController {

    private final LeadChangeRequestService leadChangeRequestService;

    public LeadChangeRequestController(LeadChangeRequestService leadChangeRequestService) {
        this.leadChangeRequestService = leadChangeRequestService;
    }

    @PostMapping("/api/v1/leads/{leadId}/change-requests")
    public ResponseEntity<ApiResponse<LeadChangeRequestResponse>> createChangeRequest(
            @PathVariable UUID leadId,
            @Valid @RequestBody LeadChangeRequestCreateRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LeadChangeRequestResponse created = leadChangeRequestService.createChangeRequest(leadId, request,
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(created, "Change request submitted"));
    }

    @GetMapping("/api/v1/leads/{leadId}/change-requests")
    public ResponseEntity<ApiResponse<List<LeadChangeRequestResponse>>> getChangeRequestsForLead(
            @PathVariable UUID leadId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<LeadChangeRequestResponse> requests = leadChangeRequestService.getChangeRequestsForLead(leadId,
                currentUser.getOrganizationId(), currentUser.getId(), isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(requests, "Change requests retrieved successfully"));
    }

    @GetMapping("/api/v1/lead-change-requests/pending")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<LeadChangeRequestResponse>>> getPendingChangeRequests(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<LeadChangeRequestResponse> requests = leadChangeRequestService
                .getPendingChangeRequests(currentUser.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(requests, "Pending change requests retrieved successfully"));
    }

    @PostMapping("/api/v1/lead-change-requests/{id}/decide")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<LeadChangeRequestResponse>> decideChangeRequest(
            @PathVariable UUID id,
            @Valid @RequestBody LeadChangeRequestDecideRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LeadChangeRequestResponse decided = leadChangeRequestService.decideChangeRequest(id, request.approve(),
                currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(decided, "Change request decided"));
    }

    private boolean isAdmin(UserPrincipal currentUser) {
        return currentUser.getRole() == UserRole.ADMIN;
    }
}
