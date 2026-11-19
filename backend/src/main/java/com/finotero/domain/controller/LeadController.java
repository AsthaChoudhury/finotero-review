package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lead.ConvertLeadRequest;
import com.finotero.domain.dto.lead.ConvertLeadResponse;
import com.finotero.domain.dto.lead.LeadResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.LeadService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {

    private final LeadService leadService;

    public LeadController(LeadService leadService) {
        this.leadService = leadService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<LeadResponse>>> getAllLeads(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<LeadResponse> leads = leadService.getAllLeads(currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(leads, "Leads retrieved successfully"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<LeadResponse>> getLeadById(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LeadResponse lead = leadService.getLeadById(id, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.ok(ApiResponse.success(lead, "Lead retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<LeadResponse>> createLead(
            @Valid @RequestBody LeadRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LeadResponse lead = leadService.createLead(request, currentUser.getOrganizationId(), currentUser.getId(),
                isAdmin(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(lead, "Lead created successfully"));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<LeadResponse>> updateLead(
            @PathVariable UUID id,
            @Valid @RequestBody LeadRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        LeadResponse lead = leadService.updateLead(id, request, currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(lead, "Lead updated successfully"));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteLead(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        leadService.softDeleteLead(id, currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(null, "Lead deleted successfully"));
    }

    @PostMapping("/{id}/convert")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<ConvertLeadResponse>> convertLead(
            @PathVariable UUID id,
            @Valid @RequestBody ConvertLeadRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        ConvertLeadResponse result = leadService.convertLead(id, request, currentUser.getOrganizationId(),
                currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(result, "Lead converted to customer"));
    }

    private boolean isAdmin(UserPrincipal currentUser) {
        return currentUser.getRole() == UserRole.ADMIN;
    }
}
