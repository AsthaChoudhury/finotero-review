package com.finotero.domain.service;

import com.finotero.domain.dto.lead.ConvertLeadRequest;
import com.finotero.domain.dto.lead.ConvertLeadResponse;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lead.LeadResponse;

import java.util.List;
import java.util.UUID;

public interface LeadService {

    List<LeadResponse> getAllLeads(UUID orgId, UUID currentUserId, boolean isAdmin);

    LeadResponse getLeadById(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin);

    LeadResponse createLead(LeadRequest request, UUID orgId, UUID userId, boolean isAdmin);

    LeadResponse updateLead(UUID id, LeadRequest request, UUID orgId, UUID userId);

    void softDeleteLead(UUID id, UUID orgId, UUID userId);

    ConvertLeadResponse convertLead(UUID id, ConvertLeadRequest request, UUID orgId, UUID userId);
}
