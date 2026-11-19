package com.finotero.domain.dto.application;

import com.finotero.domain.enums.ApplicationStatus;
import java.time.OffsetDateTime;
import java.util.UUID;

public record StageHistoryResponseDto(
                UUID id,
                UUID applicationId,
                ApplicationStatus fromStatus,
                ApplicationStatus toStatus,
                String reason,
                UUID changedBy,
                OffsetDateTime changedAt) {
}