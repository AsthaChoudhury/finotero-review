package com.finotero.domain.controller;

import com.finotero.domain.dto.ApiResponse;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.company.CompanyResponse;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.CompanyService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/companies")
public class CompanyController {

    private final CompanyService companyService;

    public CompanyController(CompanyService companyService) {
        this.companyService = companyService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<CompanyResponse>>> getAllCompanies(
            @AuthenticationPrincipal UserPrincipal currentUser) {
        List<CompanyResponse> companies = companyService.getAllCompanies(currentUser.getOrganizationId(),
                currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(companies, "Companies retrieved successfully"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CompanyResponse>> getCompanyById(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        CompanyResponse company = companyService.getCompanyById(id, currentUser.getOrganizationId(),
                currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(company, "Company retrieved successfully"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CompanyResponse>> createCompany(
            @Valid @RequestBody CompanyRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        CompanyResponse company = companyService.createCompany(request, currentUser.getOrganizationId(),
                currentUser.getId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(company, "Company created successfully"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CompanyResponse>> updateCompany(
            @PathVariable UUID id,
            @Valid @RequestBody CompanyRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        CompanyResponse company = companyService.updateCompany(id, request, currentUser.getOrganizationId(),
                currentUser.getId(), currentUser.getRole() == UserRole.ADMIN);
        return ResponseEntity.ok(ApiResponse.success(company, "Company updated successfully"));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteCompany(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        companyService.softDeleteCompany(id, currentUser.getOrganizationId(), currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(null, "Company deleted successfully"));
    }
}
