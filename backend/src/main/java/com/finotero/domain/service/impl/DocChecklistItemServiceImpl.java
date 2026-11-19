package com.finotero.domain.service.impl;

import com.finotero.domain.dto.document.DocChecklistItemRequest;
import com.finotero.domain.dto.document.DocChecklistItemResponse;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.entity.DocPhase;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.DocChecklistItemService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class DocChecklistItemServiceImpl implements DocChecklistItemService {

    private final DocChecklistItemRepository checklistItemRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;

    public DocChecklistItemServiceImpl(DocChecklistItemRepository checklistItemRepository,
            OrganizationRepository organizationRepository,
            UserRepository userRepository) {
        this.checklistItemRepository = checklistItemRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DocChecklistItemResponse> getChecklistItems(UUID orgId, String entityType, String scope) {
        List<DocChecklistItem> items;
        if (entityType != null) {
            items = checklistItemRepository.findAllByOrganizationIdAndEntityType(orgId, EntityType.valueOf(entityType));
        } else if (scope != null) {
            items = checklistItemRepository.findAllByOrganizationIdAndScope(orgId, ChecklistScope.valueOf(scope));
        } else {
            items = checklistItemRepository.findAllByOrganizationId(orgId);
        }
        return items.stream().map(this::mapToResponse).toList();
    }

    @Override
    @Transactional
    public DocChecklistItemResponse createChecklistItem(DocChecklistItemRequest request, UUID orgId, UUID userId) {
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        DocChecklistItem item = new DocChecklistItem();
        item.setOrganization(organization);
        item.setCreatedBy(currentUser);
        item.setUpdatedBy(currentUser);

        mapRequestToEntity(request, item);

        DocChecklistItem saved = checklistItemRepository.save(item);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public DocChecklistItemResponse updateChecklistItem(UUID id, DocChecklistItemRequest request, UUID orgId,
            UUID userId) {
        DocChecklistItem item = checklistItemRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("DocChecklistItem", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        mapRequestToEntity(request, item);
        item.setUpdatedBy(currentUser);

        DocChecklistItem updated = checklistItemRepository.save(item);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void deactivateChecklistItem(UUID id, UUID orgId, UUID userId) {
        DocChecklistItem item = checklistItemRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("DocChecklistItem", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        item.setIsActive(false);
        item.setUpdatedBy(currentUser);
        checklistItemRepository.save(item);
    }

    private void mapRequestToEntity(DocChecklistItemRequest request, DocChecklistItem item) {
        ChecklistScope scope = request.scope() != null ? ChecklistScope.valueOf(request.scope()) : ChecklistScope.CUSTOMER;
        if (scope == ChecklistScope.CUSTOMER && request.entityType() == null) {
            throw new BadRequestException("Customer checklist items need an entity type");
        }
        if (scope == ChecklistScope.LENDER && request.entityType() != null) {
            throw new BadRequestException("Lender checklist items don't have an entity type");
        }
        item.setScope(scope);
        item.setEntityType(request.entityType() != null ? EntityType.valueOf(request.entityType()) : null);
        item.setCategory(request.category());
        item.setDocName(request.docName());
        item.setSortOrder(request.sortOrder() != null ? request.sortOrder() : 0);
        item.setIsRequired(request.isRequired() != null ? request.isRequired() : true);
        item.setIsActive(request.isActive() != null ? request.isActive() : true);
        if (request.phase() != null) {
            item.setPhase(request.phase());
        } else if (item.getId() == null) {
            item.setPhase(DocPhase.defaultFor(scope, item.getEntityType(), item.getDocName()));
        }
    }

    private DocChecklistItemResponse mapToResponse(DocChecklistItem item) {
        return new DocChecklistItemResponse(
                item.getId(),
                item.getScope().name(),
                item.getEntityType() != null ? item.getEntityType().name() : null,
                item.getCategory(),
                item.getDocName(),
                item.getSortOrder(),
                item.getIsRequired(),
                item.getIsActive(),
                item.getPhase());
    }
}
