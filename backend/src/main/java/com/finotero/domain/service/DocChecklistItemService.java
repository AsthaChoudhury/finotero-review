package com.finotero.domain.service;

import com.finotero.domain.dto.document.DocChecklistItemRequest;
import com.finotero.domain.dto.document.DocChecklistItemResponse;

import java.util.List;
import java.util.UUID;

public interface DocChecklistItemService {

    List<DocChecklistItemResponse> getChecklistItems(UUID orgId, String entityType, String scope);

    DocChecklistItemResponse createChecklistItem(DocChecklistItemRequest request, UUID orgId, UUID userId);

    DocChecklistItemResponse updateChecklistItem(UUID id, DocChecklistItemRequest request, UUID orgId, UUID userId);

    void deactivateChecklistItem(UUID id, UUID orgId, UUID userId);
}
