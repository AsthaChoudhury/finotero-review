package com.finotero.domain.service;

import com.finotero.domain.dto.disbursement.DisbursementRequest;
import com.finotero.domain.dto.disbursement.DisbursementResponse;

import java.util.List;
import java.util.UUID;

public interface DisbursementService {
    List<DisbursementResponse> getDisbursements(UUID orgId, UUID userId, boolean isAdmin);

    DisbursementResponse addDisbursement(UUID applicationId, DisbursementRequest request, UUID orgId, UUID userId, boolean isAdmin);

    void deleteDisbursement(UUID id, UUID orgId, UUID userId, boolean isAdmin);
}
