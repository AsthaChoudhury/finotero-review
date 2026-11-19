package com.finotero.domain.service.impl;

import com.finotero.domain.dto.document.LenderDocumentRequest;
import com.finotero.domain.dto.document.LenderDocumentResponse;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.LenderDocument;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.DocumentSource;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.enums.DocumentStatus;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.repository.LenderDocumentRepository;
import com.finotero.domain.repository.LenderRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.LenderDocumentService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class LenderDocumentServiceImpl implements LenderDocumentService {

    private final LenderDocumentRepository lenderDocumentRepository;
    private final LenderRepository lenderRepository;
    private final DocChecklistItemRepository checklistItemRepository;
    private final UserRepository userRepository;

    public LenderDocumentServiceImpl(LenderDocumentRepository lenderDocumentRepository,
            LenderRepository lenderRepository,
            DocChecklistItemRepository checklistItemRepository,
            UserRepository userRepository) {
        this.lenderDocumentRepository = lenderDocumentRepository;
        this.lenderRepository = lenderRepository;
        this.checklistItemRepository = checklistItemRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<LenderDocumentResponse> getDocumentsForOrganization(UUID orgId) {
        return lenderDocumentRepository.findAllByOrganizationId(orgId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LenderDocumentResponse> getDocumentsForLender(UUID lenderId, UUID orgId) {
        lenderRepository.findByIdAndOrganizationId(lenderId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", lenderId));
        return lenderDocumentRepository.findAllByLenderId(lenderId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public LenderDocumentResponse upsertDocument(UUID lenderId, UUID checklistItemId, LenderDocumentRequest request,
            UUID orgId, UUID userId) {
        Lender lender = lenderRepository.findByIdAndOrganizationId(lenderId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", lenderId));
        DocChecklistItem checklistItem = checklistItemRepository.findByIdAndOrganizationId(checklistItemId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("DocChecklistItem", "id", checklistItemId));
        if (checklistItem.getScope() != ChecklistScope.LENDER) {
            throw new BadRequestException("That checklist item is a customer document, not a lender one");
        }
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        lenderDocumentRepository.ensureRow(lenderId, checklistItemId);
        LenderDocument document = lenderDocumentRepository
                .findByLenderIdAndChecklistItemId(lenderId, checklistItemId)
                .orElseGet(() -> {
                    LenderDocument created = new LenderDocument();
                    created.setLender(lender);
                    created.setChecklistItem(checklistItem);
                    return created;
                });

        document.setStatus(request.status() != null ? DocumentStatus.valueOf(request.status())
                : DocumentStatus.PENDING);
        document.setSource(request.source() != null ? DocumentSource.valueOf(request.source()) : null);
        document.setDriveFileId(request.driveFileId());
        document.setDriveFileUrl(request.driveFileUrl());
        document.setUpdatedBy(currentUser);

        LenderDocument saved = lenderDocumentRepository.save(document);
        return mapToResponse(saved);
    }

    private LenderDocumentResponse mapToResponse(LenderDocument document) {
        return new LenderDocumentResponse(
                document.getId(),
                document.getLender().getId(),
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
