package com.finotero.domain.dto;

import java.time.LocalDateTime;

import com.finotero.domain.enums.UserRole;
import com.finotero.domain.enums.UserStatus;

public record UserResponseDto(
                Long id,
                String email,
                String fullName,
                UserRole role,
                UserStatus status,
                LocalDateTime createdAt) {
}