package com.finotero.domain.service;

import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.lender.LenderContactRequest;
import com.finotero.domain.dto.lender.LenderResponse;

import java.util.List;
import java.util.UUID;

public interface LenderService {
    List<LenderResponse> getAllLenders(UUID orgId);

    LenderResponse getLenderById(UUID id, UUID orgId);

    LenderResponse createLender(LenderRequest request, UUID orgId, UUID userId);

    LenderResponse updateLender(UUID id, LenderRequest request, UUID orgId, UUID userId);

    LenderResponse updateContact(UUID id, LenderContactRequest request, UUID orgId, UUID userId);

    void softDeleteLender(UUID id, UUID orgId, UUID userId);
}
