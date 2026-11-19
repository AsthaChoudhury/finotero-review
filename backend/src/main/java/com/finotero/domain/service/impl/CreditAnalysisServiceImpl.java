package com.finotero.domain.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.analysis.CreditAnalysisRequest;
import com.finotero.domain.dto.analysis.CreditAnalysisResponse;
import com.finotero.domain.entity.CreditAnalysis;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.CreditAnalysisRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CreditAnalysisService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class CreditAnalysisServiceImpl implements CreditAnalysisService {

    private final CreditAnalysisRepository analysisRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final DealRepository dealRepository;
    private final ObjectMapper objectMapper;

    public CreditAnalysisServiceImpl(CreditAnalysisRepository analysisRepository,
            OrganizationRepository organizationRepository, UserRepository userRepository,
            DealRepository dealRepository, ObjectMapper objectMapper) {
        this.analysisRepository = analysisRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
        this.dealRepository = dealRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CreditAnalysisResponse> getAnalyses(UUID orgId, UUID userId, boolean isAdmin) {
        return analysisRepository.findAllActive(orgId).stream()
                .filter(a -> isAdmin || a.getCreatedBy().getId().equals(userId) || holds(a.getDeal(), userId))
                .map(this::toResponse).toList();
    }

    private static boolean holds(Deal deal, UUID userId) {
        return deal != null && deal.getAssignedTo() != null && deal.getAssignedTo().getId().equals(userId);
    }

    private Deal dealFor(UUID dealId, UUID orgId, UUID userId, boolean isAdmin) {
        if (dealId == null) {
            return null;
        }
        Deal deal = dealRepository.findByIdAndOrganizationId(dealId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", dealId));
        if (!isAdmin && !holds(deal, userId)) {
            throw new AccessDeniedException("You are not assigned to this deal");
        }
        return deal;
    }

    private void apply(CreditAnalysisRequest r, CreditAnalysis a, Deal deal) {
        a.setName(r.name().trim());
        a.setDeal(deal);
        a.setParsedData(write(r.parsedData()));
        a.setComputed(write(r.computed()));
        a.setInsights(write(r.insights()));
        a.setBadCount(r.badCount() == null ? 0 : r.badCount());
        a.setWarnCount(r.warnCount() == null ? 0 : r.warnCount());
    }

    @Override
    @Transactional
    public CreditAnalysisResponse createAnalysis(CreditAnalysisRequest r, UUID orgId, UUID userId, boolean isAdmin) {
        CreditAnalysis a = new CreditAnalysis();
        a.setOrganization(organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId)));
        a.setCreatedBy(userRepository.findByIdAndOrganizationId(userId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId)));
        apply(r, a, dealFor(r.dealId(), orgId, userId, isAdmin));
        return toResponse(analysisRepository.save(a));
    }

    @Override
    @Transactional
    public CreditAnalysisResponse updateAnalysis(UUID id, CreditAnalysisRequest r, UUID orgId, UUID userId,
            boolean isAdmin) {
        CreditAnalysis a = analysisRepository.findActive(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Credit analysis", "id", id));
        if (!isAdmin && !a.getCreatedBy().getId().equals(userId)) {
            throw new AccessDeniedException("Only whoever made this, or an admin, can change it");
        }
        Deal deal = a.getDeal() != null && a.getDeal().getId().equals(r.dealId()) ? a.getDeal()
                : dealFor(r.dealId(), orgId, userId, isAdmin);
        apply(r, a, deal);
        return toResponse(analysisRepository.save(a));
    }

    @Override
    @Transactional
    public void deleteAnalysis(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        CreditAnalysis a = analysisRepository.findActive(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Credit analysis", "id", id));
        if (!isAdmin && !a.getCreatedBy().getId().equals(userId)) {
            throw new AccessDeniedException("Only the person who ran this read can delete it");
        }
        a.setDeletedAt(OffsetDateTime.now());
        analysisRepository.save(a);
    }

    private String write(JsonNode node) {
        return node == null || node.isNull() ? null : node.toString();
    }

    private JsonNode read(String json) {
        if (json == null) {
            return null;
        }
        try {
            return objectMapper.readTree(json);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored analysis JSON is unreadable", e);
        }
    }

    private CreditAnalysisResponse toResponse(CreditAnalysis a) {
        Deal deal = a.getDeal();
        return new CreditAnalysisResponse(a.getId(), a.getName(),
                deal == null ? null : deal.getId(), deal == null ? null : deal.getCompany().getId(),
                read(a.getParsedData()), read(a.getComputed()), read(a.getInsights()),
                a.getBadCount(), a.getWarnCount(), a.getCreatedBy().getId(), a.getCreatedAt(), a.getUpdatedAt());
    }
}
