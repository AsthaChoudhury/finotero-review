package com.finotero.domain.controller;

import com.finotero.domain.dto.analysis.CreditAnalysisRequest;
import com.finotero.domain.dto.analysis.CreditAnalysisResponse;
import com.finotero.domain.service.CreditAnalysisService;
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
@RequestMapping("/api/v1/credit-analyses")
public class CreditAnalysisController {

    private final CreditAnalysisService analysisService;

    public CreditAnalysisController(CreditAnalysisService analysisService) {
        this.analysisService = analysisService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<CreditAnalysisResponse>>> getAnalyses(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(analysisService.getAnalyses(currentUser.getOrganizationId(),
                currentUser.getId(), currentUser.getRole() == UserRole.ADMIN),
                "Analyses retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CreditAnalysisResponse>> createAnalysis(
            @Valid @RequestBody CreditAnalysisRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        CreditAnalysisResponse a = analysisService.createAnalysis(request, currentUser.getOrganizationId(),
                currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(a, "Analysis saved"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CreditAnalysisResponse>> updateAnalysis(
            @PathVariable UUID id,
            @Valid @RequestBody CreditAnalysisRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(ApiResponse.success(analysisService.updateAnalysis(id, request,
                currentUser.getOrganizationId(), currentUser.getId(), currentUser.getRole() == UserRole.ADMIN),
                "Analysis saved"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteAnalysis(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        analysisService.deleteAnalysis(id, currentUser.getOrganizationId(), currentUser.getId(),
                currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(null, "Analysis deleted"));
    }
}
