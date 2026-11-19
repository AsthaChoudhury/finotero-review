package com.finotero.domain.service;

import com.finotero.domain.dto.analysis.CreditAnalysisRequest;
import com.finotero.domain.dto.analysis.CreditAnalysisResponse;

import java.util.List;
import java.util.UUID;

public interface CreditAnalysisService {
    List<CreditAnalysisResponse> getAnalyses(UUID orgId, UUID userId, boolean isAdmin);

    CreditAnalysisResponse createAnalysis(CreditAnalysisRequest request, UUID orgId, UUID userId, boolean isAdmin);

    CreditAnalysisResponse updateAnalysis(UUID id, CreditAnalysisRequest request, UUID orgId, UUID userId, boolean isAdmin);

    void deleteAnalysis(UUID id, UUID orgId, UUID userId, boolean isAdmin);
}
