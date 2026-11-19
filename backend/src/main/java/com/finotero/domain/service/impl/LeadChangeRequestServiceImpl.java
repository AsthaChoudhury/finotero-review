package com.finotero.domain.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.lead.LeadChangeRequestCreateRequest;
import com.finotero.domain.dto.lead.LeadChangeRequestResponse;
import com.finotero.domain.dto.lead.LeadChangeRequestResponse.ChangeEntry;
import com.finotero.domain.entity.Lead;
import com.finotero.domain.entity.LeadChangeRequest;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ChangeRequestStatus;
import com.finotero.domain.enums.LeadStage;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.ChangeRequestRepository;
import com.finotero.domain.repository.LeadRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.LeadChangeRequestService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class LeadChangeRequestServiceImpl implements LeadChangeRequestService {

    private final ChangeRequestRepository changeRequestRepository;
    private final LeadRepository leadRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public LeadChangeRequestServiceImpl(ChangeRequestRepository changeRequestRepository,
            LeadRepository leadRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper) {
        this.changeRequestRepository = changeRequestRepository;
        this.leadRepository = leadRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<LeadChangeRequestResponse> getChangeRequestsForLead(UUID leadId, UUID orgId, UUID userId,
            boolean isAdmin) {
        Lead lead = leadRepository.findByIdAndOrganizationId(leadId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", leadId));
        assertVisible(lead, userId, isAdmin);
        return changeRequestRepository.findAllByLeadIdAndOrganizationId(leadId, orgId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LeadChangeRequestResponse> getPendingChangeRequests(UUID orgId) {
        return changeRequestRepository.findAllByOrganizationIdAndStatus(orgId, ChangeRequestStatus.PENDING).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public LeadChangeRequestResponse createChangeRequest(UUID leadId, LeadChangeRequestCreateRequest request,
            UUID orgId, UUID userId, boolean isAdmin) {
        Lead lead = leadRepository.findByIdAndOrganizationId(leadId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lead", "id", leadId));
        assertVisible(lead, userId, isAdmin);
        User requestedBy = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        Map<String, ChangeEntry> changes = new LinkedHashMap<>();
        if (request.stage() != null) {
            String from = lead.getStage() != null ? lead.getStage().name() : null;
            changes.put("stage", new ChangeEntry(from, LeadStage.valueOf(request.stage()).name()));
        }
        if (request.note() != null) {
            changes.put("note", new ChangeEntry(lead.getNote(), request.note()));
        }
        if (request.nextAt() != null) {
            String from = lead.getNextAt() != null ? lead.getNextAt().toString() : null;
            changes.put("nextAt", new ChangeEntry(from, request.nextAt().toString()));
        }
        if (changes.isEmpty()) {
            throw new IllegalArgumentException("A change request must propose at least one field change");
        }

        LeadChangeRequest changeRequest = new LeadChangeRequest();
        changeRequest.setLead(lead);
        changeRequest.setRequestedBy(requestedBy);
        changeRequest.setChanges(writeChanges(changes));
        changeRequest.setReason(request.reason());
        changeRequest.setStatus(ChangeRequestStatus.PENDING);

        LeadChangeRequest saved = changeRequestRepository.save(changeRequest);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public LeadChangeRequestResponse decideChangeRequest(UUID id, boolean approve, UUID orgId, UUID userId) {
        LeadChangeRequest changeRequest = changeRequestRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("LeadChangeRequest", "id", id));
        if (changeRequest.getStatus() != ChangeRequestStatus.PENDING) {
            throw new ConflictException("This change request has already been decided");
        }
        User decidedBy = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        if (approve) {
            applyChanges(changeRequest.getLead(), readChanges(changeRequest.getChanges()));
            changeRequest.getLead().setUpdatedBy(decidedBy);
            leadRepository.save(changeRequest.getLead());
        }

        changeRequest.setStatus(approve ? ChangeRequestStatus.APPROVED : ChangeRequestStatus.REJECTED);
        changeRequest.setDecidedBy(decidedBy);
        changeRequest.setDecidedAt(OffsetDateTime.now());

        LeadChangeRequest saved = changeRequestRepository.save(changeRequest);
        return mapToResponse(saved);
    }

    private void applyChanges(Lead lead, Map<String, ChangeEntry> changes) {
        if (changes.containsKey("stage")) {
            lead.setStage(LeadStage.valueOf(changes.get("stage").to()));
        }
        if (changes.containsKey("note")) {
            lead.setNote(changes.get("note").to());
        }
        if (changes.containsKey("nextAt")) {
            String to = changes.get("nextAt").to();
            lead.setNextAt(to != null ? OffsetDateTime.parse(to) : null);
        }
    }

    private String writeChanges(Map<String, ChangeEntry> changes) {
        try {
            return objectMapper.writeValueAsString(changes);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize lead change request", e);
        }
    }

    private Map<String, ChangeEntry> readChanges(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, ChangeEntry>>() {
            });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to parse lead change request", e);
        }
    }

    private LeadChangeRequestResponse mapToResponse(LeadChangeRequest changeRequest) {
        return new LeadChangeRequestResponse(
                changeRequest.getId(),
                changeRequest.getLead().getId(),
                changeRequest.getRequestedBy().getId(),
                changeRequest.getRequestedAt(),
                readChanges(changeRequest.getChanges()),
                changeRequest.getReason(),
                changeRequest.getStatus().name(),
                changeRequest.getDecidedBy() != null ? changeRequest.getDecidedBy().getId() : null,
                changeRequest.getDecidedAt());
    }

    private void assertVisible(Lead lead, UUID userId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        if (lead.getAssignedTo() == null || !lead.getAssignedTo().getId().equals(userId)) {
            throw new AccessDeniedException("This lead is not assigned to you");
        }
    }
}
