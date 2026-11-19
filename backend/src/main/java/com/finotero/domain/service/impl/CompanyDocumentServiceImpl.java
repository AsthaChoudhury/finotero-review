package com.finotero.domain.service.impl;

import com.finotero.domain.dto.document.CompanyDocumentRequest;
import com.finotero.domain.dto.document.CompanyDocumentResponse;
import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.CompanyDocument;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.DocumentSource;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.enums.DocumentStatus;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.CompanyDocumentRepository;
import com.finotero.domain.repository.CompanyRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CompanyDocumentService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class CompanyDocumentServiceImpl implements CompanyDocumentService {

    private final CompanyDocumentRepository companyDocumentRepository;
    private final CompanyRepository companyRepository;
    private final DocChecklistItemRepository checklistItemRepository;
    private final UserRepository userRepository;
    private final DealRepository dealRepository;

    public CompanyDocumentServiceImpl(CompanyDocumentRepository companyDocumentRepository,
            CompanyRepository companyRepository,
            DocChecklistItemRepository checklistItemRepository,
            UserRepository userRepository,
            DealRepository dealRepository) {
        this.companyDocumentRepository = companyDocumentRepository;
        this.companyRepository = companyRepository;
        this.checklistItemRepository = checklistItemRepository;
        this.userRepository = userRepository;
        this.dealRepository = dealRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CompanyDocumentResponse> getDocumentsForCompany(UUID companyId, UUID orgId, UUID userId,
            boolean isAdmin) {
        companyRepository.findByIdAndOrganizationId(companyId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", companyId));
        if (!isAdmin && !companyRepository.isVisibleToAgent(companyId, orgId, userId)) {
            throw new ResourceNotFoundException("Company", "id", companyId);
        }
        return companyDocumentRepository.findAllByCompanyId(companyId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public CompanyDocumentResponse upsertDocument(UUID companyId, UUID checklistItemId,
            CompanyDocumentRequest request, UUID orgId, UUID userId, boolean isAdmin) {
        Company company = companyRepository.findByIdAndOrganizationId(companyId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", companyId));
        if (!isAdmin && !dealRepository.existsAssignedForCompany(companyId, orgId, userId)) {
            throw new AccessDeniedException("You can only update documents for customers you have a deal with");
        }
        DocChecklistItem checklistItem = checklistItemRepository.findByIdAndOrganizationId(checklistItemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("DocChecklistItem", "id", checklistItemId));
        if (checklistItem.getScope() != ChecklistScope.CUSTOMER) {
            throw new BadRequestException("That checklist item is a lender document, not a customer one");
        }
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        companyDocumentRepository.ensureRow(companyId, checklistItemId);
        CompanyDocument document = companyDocumentRepository
                .findByCompanyIdAndChecklistItemId(companyId, checklistItemId)
                .orElseGet(() -> {
                    CompanyDocument created = new CompanyDocument();
                    created.setCompany(company);
                    created.setChecklistItem(checklistItem);
                    return created;
                });

        document.setStatus(request.status() != null ? DocumentStatus.valueOf(request.status())
                : DocumentStatus.PENDING);
        document.setSource(request.source() != null ? DocumentSource.valueOf(request.source()) : null);
        document.setDriveFileId(request.driveFileId());
        document.setDriveFileUrl(request.driveFileUrl());
        document.setUpdatedBy(currentUser);

        CompanyDocument saved = companyDocumentRepository.save(document);
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<CompanyDocumentResponse> getDocumentsForOrganization(UUID orgId, UUID userId, boolean isAdmin) {
        List<CompanyDocument> docs = isAdmin
                ? companyDocumentRepository.findAllByOrganizationId(orgId)
                : companyDocumentRepository.findAllVisibleToAgent(orgId, userId);
        return docs.stream().map(this::mapToResponse).toList();
    }

    private CompanyDocumentResponse mapToResponse(CompanyDocument document) {
        return new CompanyDocumentResponse(
                document.getId(),
                document.getCompany().getId(),
                document.getChecklistItem().getId(),
                document.getChecklistItem().getDocName(),
                document.getChecklistItem().getCategory(),
                document.getStatus() != null ? document.getStatus().name() : null,
                document.getSource() != null ? document.getSource().name() : null,
                document.getDriveFileId(),
                document.getDriveFileUrl(),
                document.getUpdatedAt(),
                document.getUpdatedBy() != null ? document.getUpdatedBy().getId() : null);
    }
}
