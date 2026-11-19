package com.finotero.domain.service;

import com.finotero.domain.dto.application.*;
import com.finotero.domain.enums.ApplicationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.UUID;

public interface ApplicationService {
    Page<ApplicationResponseDto> getApplications(UUID orgId, ApplicationStatus status, Pageable pageable,
            UUID currentUserId, boolean isAdmin);

    ApplicationResponseDto getApplicationById(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin);

    ApplicationResponseDto createApplication(CreateApplicationRequestDto dto, UUID orgId, UUID userId,
            boolean isAdmin);

    ApplicationResponseDto updateApplication(UUID id, UpdateApplicationRequestDto dto, UUID orgId, UUID userId,
            boolean isAdmin);

    ApplicationResponseDto changeStatus(UUID id, ChangeApplicationStatusRequestDto dto, UUID orgId, UUID userId,
            boolean isAdmin);

    void deleteApplication(UUID id, UUID orgId, UUID userId, boolean isAdmin);

    List<StageHistoryResponseDto> getStageHistory(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin);
}
