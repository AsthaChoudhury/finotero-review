package com.finotero.domain.service.impl;

import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.company.CompanyResponse;
import com.finotero.domain.dto.deal.DealRequest;
import com.finotero.domain.dto.deal.DealResponse;
import com.finotero.domain.dto.lead.ConvertLeadRequest;
import com.finotero.domain.dto.lead.ConvertLeadResponse;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lead.LeadResponse;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.Lead;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.Product;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.LeadStage;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.LeadRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.ProductRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CompanyService;
import com.finotero.domain.service.DealService;
import com.finotero.domain.service.LeadService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class LeadServiceImpl implements LeadService {

    private final LeadRepository leadRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final DealRepository dealRepository;
    private final CompanyService companyService;
    private final DealService dealService;

    public LeadServiceImpl(LeadRepository leadRepository,
            OrganizationRepository organizationRepository,
            UserRepository userRepository,
            ProductRepository productRepository,
            DealRepository dealRepository,
            CompanyService companyService,
            DealService dealService) {
        this.leadRepository = leadRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.dealRepository = dealRepository;
        this.companyService = companyService;
        this.dealService = dealService;
    }

    @Override
    @Transactional
    public ConvertLeadResponse convertLead(UUID id, ConvertLeadRequest request, UUID orgId, UUID userId) {
        Lead lead = leadRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", id));
        if (lead.getConvertedDeal() != null) {
            throw new ConflictException("This lead has already been converted");
        }
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        String companyName = lead.getCompanyName() != null && !lead.getCompanyName().isBlank()
                ? lead.getCompanyName().trim()
                : lead.getName();
        String email = lead.getEmail() != null && lead.getEmail().matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
                ? lead.getEmail().trim()
                : null;

        CompanyResponse company = companyService.createCompany(
                new CompanyRequest(companyName, request.entityType(), email, lead.getPhone()),
                orgId, userId);
        DealResponse deal = dealService.createDeal(
                new DealRequest(company.id(), null, null,
                        lead.getProduct() != null ? lead.getProduct().getId() : null,
                        lead.getSource(), null, null,
                        lead.getAssignedTo() != null ? lead.getAssignedTo().getId() : null,
                        null, null, null, null, null, null, null, null, null, null, null, null, null, null),
                orgId, userId, true);

        lead.setStage(LeadStage.CONVERTED);
        lead.setConvertedDeal(dealRepository.getReferenceById(deal.id()));
        lead.setUpdatedBy(currentUser);
        Lead saved = leadRepository.save(lead);

        return new ConvertLeadResponse(company.id(), deal.id(), mapToResponse(saved));
    }

    @Override
    @Transactional(readOnly = true)
    public List<LeadResponse> getAllLeads(UUID orgId, UUID currentUserId, boolean isAdmin) {
        List<Lead> leads = isAdmin
                ? leadRepository.findAllByOrganizationId(orgId)
                : leadRepository.findAllByOrganizationIdAndAssignedToId(orgId, currentUserId);
        return leads.stream().map(this::mapToResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public LeadResponse getLeadById(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin) {
        Lead lead = leadRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", id));
        assertVisible(lead, currentUserId, isAdmin);
        return mapToResponse(lead);
    }

    @Override
    @Transactional
    public LeadResponse createLead(LeadRequest request, UUID orgId, UUID userId, boolean isAdmin) {
        if (!isAdmin) {
            if (request.assignedToId() != null && !request.assignedToId().equals(userId)) {
                throw new AccessDeniedException("Only an admin can assign a lead to someone else");
            }
            if (request.convertedDealId() != null || LeadStage.CONVERTED.name().equals(request.stage())) {
                throw new AccessDeniedException("Only an admin can convert a lead");
            }
            request = new LeadRequest(request.name(), request.companyName(), request.phone(), request.email(),
                    request.source(), request.productId(), request.stage(), userId, request.note(), request.nextAt(),
                    null);
        }
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        Lead lead = new Lead();
        lead.setOrganization(organization);
        lead.setCreatedBy(currentUser);
        lead.setUpdatedBy(currentUser);

        mapRequestToEntity(request, lead, currentUser, orgId);

        Lead saved = leadRepository.save(lead);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public LeadResponse updateLead(UUID id, LeadRequest request, UUID orgId, UUID userId) {
        Lead lead = leadRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        mapRequestToEntity(request, lead, currentUser, orgId);
        lead.setUpdatedBy(currentUser);

        Lead updated = leadRepository.save(lead);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void softDeleteLead(UUID id, UUID orgId, UUID userId) {
        Lead lead = leadRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        lead.setDeletedAt(OffsetDateTime.now());
        lead.setUpdatedBy(currentUser);
        leadRepository.save(lead);
    }

    private void assertVisible(Lead lead, UUID currentUserId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        boolean assignedToCurrentUser = lead.getAssignedTo() != null
                && lead.getAssignedTo().getId().equals(currentUserId);
        if (!assignedToCurrentUser) {
            throw new AccessDeniedException("You are not assigned to this lead");
        }
    }

    private void mapRequestToEntity(LeadRequest request, Lead lead, User currentUser, UUID orgId) {
        lead.setName(request.name());
        lead.setCompanyName(request.companyName());
        lead.setPhone(request.phone());
        lead.setEmail(request.email());
        lead.setSource(request.source());
        lead.setStage(request.stage() != null ? LeadStage.valueOf(request.stage()) : LeadStage.NEW);
        lead.setNote(request.note());
        lead.setNextAt(request.nextAt());

        if (request.productId() != null) {
            Product product = productRepository.findByIdAndOrganizationId(request.productId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Product", "id", request.productId()));
            lead.setProduct(product);
        } else {
            lead.setProduct(null);
        }

        if (request.convertedDealId() != null) {
            Deal deal = dealRepository.findByIdAndOrganizationId(request.convertedDealId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", request.convertedDealId()));
            lead.setConvertedDeal(deal);
        } else {
            lead.setConvertedDeal(null);
        }

        if (request.assignedToId() != null) {
            if (lead.getAssignedTo() == null || !lead.getAssignedTo().getId().equals(request.assignedToId())) {
                User assignedTo = userRepository.findByIdAndOrganizationId(request.assignedToId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("User", "id", request.assignedToId()));
                lead.setAssignedTo(assignedTo);
                lead.setAssignedBy(currentUser);
                lead.setAssignedAt(OffsetDateTime.now());
            }
        } else {
            lead.setAssignedTo(null);
            lead.setAssignedBy(null);
            lead.setAssignedAt(null);
        }
    }

    private LeadResponse mapToResponse(Lead lead) {
        return new LeadResponse(
                lead.getId(),
                lead.getOrganization().getId(),
                lead.getName(),
                lead.getCompanyName(),
                lead.getPhone(),
                lead.getEmail(),
                lead.getSource(),
                lead.getProduct() != null ? lead.getProduct().getId() : null,
                lead.getStage() != null ? lead.getStage().name() : null,
                lead.getAssignedTo() != null ? lead.getAssignedTo().getId() : null,
                lead.getAssignedAt(),
                lead.getAssignedBy() != null ? lead.getAssignedBy().getId() : null,
                lead.getNote(),
                lead.getNextAt(),
                lead.getConvertedDeal() != null ? lead.getConvertedDeal().getId() : null,
                lead.getVersion(),
                lead.getCreatedAt(),
                lead.getUpdatedAt());
    }
}
