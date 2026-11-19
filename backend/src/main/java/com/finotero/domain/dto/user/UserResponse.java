package com.finotero.domain.dto.user;

import com.finotero.domain.enums.UserRole;

import java.time.OffsetDateTime;
import java.util.UUID;

public record UserResponse(
                UUID id,
                UUID organizationId,
                String name,
                String email,
                UserRole role,
                Boolean isActive,
                Boolean mustChangePassword,
                OffsetDateTime lastSeenAt,
                OffsetDateTime createdAt,
                OffsetDateTime lockedUntil) {
}
