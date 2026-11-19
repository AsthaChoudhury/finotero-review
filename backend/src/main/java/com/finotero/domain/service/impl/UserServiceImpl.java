package com.finotero.domain.service.impl;

import com.finotero.domain.dto.user.CreateUserRequest;
import com.finotero.domain.dto.user.ResetPasswordRequest;
import com.finotero.domain.dto.user.UpdateUserRequest;
import com.finotero.domain.dto.user.UserResponse;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.repository.UserSessionRepository;
import com.finotero.domain.service.UserService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final UserSessionRepository userSessionRepository;
    private final PasswordEncoder passwordEncoder;

    public UserServiceImpl(UserRepository userRepository,
            OrganizationRepository organizationRepository,
            UserSessionRepository userSessionRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.userSessionRepository = userSessionRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers(UUID orgId) {
        return userRepository.findAllByOrganizationId(orgId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserById(UUID id, UUID orgId) {
        return mapToResponse(findInOrg(id, orgId));
    }

    @Override
    @Transactional
    public UserResponse createUser(CreateUserRequest request, UUID orgId, UUID currentUserId) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("A user with that email already exists");
        }
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = findInOrg(currentUserId, orgId);

        User user = new User();
        user.setOrganization(organization);
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setRole(request.role());
        user.setPasswordHash(passwordEncoder.encode(request.temporaryPassword()));
        user.setMustChangePassword(true);
        user.setIsActive(true);
        user.setCreatedBy(currentUser);
        user.setUpdatedBy(currentUser);

        return mapToResponse(userRepository.save(user));
    }

    @Override
    @Transactional
    public UserResponse updateUser(UUID id, UpdateUserRequest request, UUID orgId, UUID currentUserId) {
        User user = findInOrg(id, orgId);
        User currentUser = findInOrg(currentUserId, orgId);

        if (id.equals(currentUserId)) {
            if (request.role() != user.getRole()) {
                throw new BadRequestException("You can't change your own role");
            }
            if (!request.isActive()) {
                throw new BadRequestException("You can't deactivate yourself");
            }
        }

        boolean deactivating = Boolean.TRUE.equals(user.getIsActive()) && !request.isActive();

        user.setName(request.name().trim());
        user.setRole(request.role());
        user.setIsActive(request.isActive());
        user.setUpdatedBy(currentUser);

        if (deactivating) {
            revokeSessions(user.getId());
        }

        return mapToResponse(userRepository.save(user));
    }

    @Override
    @Transactional
    public void resetPassword(UUID id, ResetPasswordRequest request, UUID orgId, UUID currentUserId) {
        if (id.equals(currentUserId)) {
            throw new BadRequestException("Use change password for your own account");
        }
        User user = findInOrg(id, orgId);
        User currentUser = findInOrg(currentUserId, orgId);

        user.setPasswordHash(passwordEncoder.encode(request.temporaryPassword()));
        user.setMustChangePassword(true);
        user.setFailedLogins(0);
        user.setLockedUntil(null);
        user.setUpdatedBy(currentUser);
        userRepository.save(user);

        revokeSessions(user.getId());
    }

    private User findInOrg(UUID id, UUID orgId) {
        return userRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
    }

    private void revokeSessions(UUID userId) {
        OffsetDateTime now = OffsetDateTime.now();
        userSessionRepository.findAllByUserIdAndRevokedAtIsNull(userId)
                .forEach(session -> session.setRevokedAt(now));
    }

    private UserResponse mapToResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getOrganization() != null ? user.getOrganization().getId() : null,
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getIsActive(),
                user.getMustChangePassword(),
                user.getLastSeenAt(),
                user.getCreatedAt(),
                user.isLocked(OffsetDateTime.now()) ? user.getLockedUntil() : null);
    }
}
