package com.finotero.domain.dto.auth;

import java.util.UUID;

public class AuthResponse {

    private String token;
    private String tokenType = "Bearer";
    private String refreshToken;
    private UUID userId;
    private String fullName;
    private String email;
    private String role;
    private UUID organizationId;
    private boolean mustChangePassword;

    public AuthResponse() {
    }

    public AuthResponse(String token, String tokenType, UUID userId, String fullName,
            String email, String role, UUID organizationId) {
        this.token = token;
        this.tokenType = tokenType;
        this.userId = userId;
        this.fullName = fullName;
        this.email = email;
        this.role = role;
        this.organizationId = organizationId;
    }

    public static Builder builder() {
        return new Builder();
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getTokenType() {
        return tokenType;
    }

    public void setTokenType(String tokenType) {
        this.tokenType = tokenType;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public UUID getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(UUID organizationId) {
        this.organizationId = organizationId;
    }

    public String getRefreshToken() {
        return refreshToken;
    }

    public void setRefreshToken(String refreshToken) {
        this.refreshToken = refreshToken;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    public void setMustChangePassword(boolean mustChangePassword) {
        this.mustChangePassword = mustChangePassword;
    }

    public static class Builder {
        private final AuthResponse response = new AuthResponse();

        public Builder token(String token) {
            response.setToken(token);
            return this;
        }

        public Builder tokenType(String tokenType) {
            response.setTokenType(tokenType);
            return this;
        }

        public Builder userId(UUID userId) {
            response.setUserId(userId);
            return this;
        }

        public Builder fullName(String fullName) {
            response.setFullName(fullName);
            return this;
        }

        public Builder email(String email) {
            response.setEmail(email);
            return this;
        }

        public Builder role(String role) {
            response.setRole(role);
            return this;
        }

        public Builder organizationId(UUID organizationId) {
            response.setOrganizationId(organizationId);
            return this;
        }

        public AuthResponse build() {
            return response;
        }
    }
}