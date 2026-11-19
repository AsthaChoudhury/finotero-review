package com.finotero.domain.service;

import com.finotero.domain.dto.communication.CommunicationRequest;
import com.finotero.domain.dto.communication.CommunicationResponse;

import java.util.List;
import java.util.UUID;

public interface CommunicationService {
    CommunicationResponse log(CommunicationRequest request, UUID orgId, UUID userId, boolean isAdmin);

    boolean canSendEmail();

    CommunicationResponse sendEmail(CommunicationRequest request, UUID orgId, UUID userId, boolean isAdmin);

    List<CommunicationResponse> forCompany(UUID companyId, UUID orgId, UUID userId, boolean isAdmin);
}
