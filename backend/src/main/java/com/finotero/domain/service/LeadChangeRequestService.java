package com.finotero.domain.service;

import com.finotero.domain.dto.lead.LeadChangeRequestCreateRequest;
import com.finotero.domain.dto.lead.LeadChangeRequestResponse;

import java.util.List;
import java.util.UUID;

public interface LeadChangeRequestService {

    List<LeadChangeRequestResponse> getChangeRequestsForLead(UUID leadId, UUID orgId, UUID userId, boolean isAdmin);

    List<LeadChangeRequestResponse> getPendingChangeRequests(UUID orgId);

    LeadChangeRequestResponse createChangeRequest(UUID leadId, LeadChangeRequestCreateRequest request, UUID orgId,
            UUID userId, boolean isAdmin);

    LeadChangeRequestResponse decideChangeRequest(UUID id, boolean approve, UUID orgId, UUID userId);
}
