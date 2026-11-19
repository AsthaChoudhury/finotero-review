package com.finotero.domain.service.impl;

import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.company.CompanyResponse;
import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.ApplicationRepository;
import com.finotero.domain.repository.CompanyRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CompanyService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class CompanyServiceImpl implements CompanyService {

    private final CompanyRepository companyRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final DealRepository dealRepository;
    private final ApplicationRepository applicationRepository;

    public CompanyServiceImpl(CompanyRepository companyRepository,
            OrganizationRepository organizationRepository,
            UserRepository userRepository,
            DealRepository dealRepository,
            ApplicationRepository applicationRepository) {
        this.companyRepository = companyRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.dealRepository = dealRepository;
        this.applicationRepository = applicationRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CompanyResponse> getAllCompanies(UUID orgId, UUID userId, boolean isAdmin) {
        List<Company> companies = isAdmin
                ? companyRepository.findAllByOrganizationId(orgId)
                : companyRepository.findAllVisibleToAgent(orgId, userId);
        return companies.stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CompanyResponse getCompanyById(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Company company = companyRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", id));
        if (!isAdmin && !companyRepository.isVisibleToAgent(id, orgId, userId)) {
            throw new ResourceNotFoundException("Company", "id", id);
        }
        return mapToResponse(company);
    }

    @Override
    @Transactional
    public CompanyResponse createCompany(CompanyRequest request, UUID orgId, UUID userId) {
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        Company company = new Company();
        company.setOrganization(organization);
        company.setCreatedBy(currentUser);
        company.setUpdatedBy(currentUser);

        mapRequestToEntity(request, company);

        Company saved = companyRepository.save(company);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public CompanyResponse updateCompany(UUID id, CompanyRequest request, UUID orgId, UUID userId,
            boolean isAdmin) {
        Company company = companyRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", id));
        if (!isAdmin && !dealRepository.existsAssignedForCompany(id, orgId, userId)) {
            throw new AccessDeniedException("You can only edit customers you have a deal with");
        }
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        mapRequestToEntity(request, company);
        company.setUpdatedBy(currentUser);

        Company updated = companyRepository.save(company);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void softDeleteCompany(UUID id, UUID orgId, UUID userId) {
        Company company = companyRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        OffsetDateTime now = OffsetDateTime.now();
        applicationRepository.softDeleteByCompanyId(id, now);
        dealRepository.softDeleteByCompanyId(id, now);
        company.setDeletedAt(now);
        company.setUpdatedBy(currentUser);
        companyRepository.save(company);
    }

    private void mapRequestToEntity(CompanyRequest request, Company company) {
        company.setName(request.name());
        company.setEntityType(request.entityType());
        company.setContactEmail(request.contactEmail());
        company.setContactPhone(request.contactPhone());
    }

    private CompanyResponse mapToResponse(Company company) {
        return new CompanyResponse(
                company.getId(),
                company.getOrganization().getId(),
                company.getName(),
                company.getEntityType(),
                company.getContactEmail(),
                company.getContactPhone(),
                company.getCreatedAt(),
                company.getUpdatedAt());
    }
}
