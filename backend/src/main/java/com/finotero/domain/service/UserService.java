package com.finotero.domain.service;

import com.finotero.domain.dto.user.CreateUserRequest;
import com.finotero.domain.dto.user.ResetPasswordRequest;
import com.finotero.domain.dto.user.UpdateUserRequest;
import com.finotero.domain.dto.user.UserResponse;

import java.util.List;
import java.util.UUID;

public interface UserService {

    List<UserResponse> getAllUsers(UUID orgId);

    UserResponse getUserById(UUID id, UUID orgId);

    UserResponse createUser(CreateUserRequest request, UUID orgId, UUID currentUserId);

    UserResponse updateUser(UUID id, UpdateUserRequest request, UUID orgId, UUID currentUserId);

    void resetPassword(UUID id, ResetPasswordRequest request, UUID orgId, UUID currentUserId);
}
