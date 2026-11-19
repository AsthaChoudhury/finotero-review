package com.finotero.domain.service;

import com.finotero.domain.dto.settings.WorkspaceSettingsRequest;
import com.finotero.domain.dto.settings.WorkspaceSettingsResponse;

import java.util.UUID;

public interface WorkspaceSettingsService {
    WorkspaceSettingsResponse getSettings(UUID orgId);

    WorkspaceSettingsResponse updateSettings(WorkspaceSettingsRequest request, UUID orgId);
}
