package com.finotero.domain.dto.auth;

import com.finotero.domain.enums.UserRole;

import java.time.LocalDateTime;
import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        UUID organizationId,
        String fullName,
        String email,
        String phone,
        UserRole role,
        Boolean isActive,
        LocalDateTime lastLoginAt,
        LocalDateTime createdAt) {
}