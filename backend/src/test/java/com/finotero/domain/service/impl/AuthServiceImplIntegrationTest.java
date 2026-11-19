package com.finotero.domain.service.impl;

import com.finotero.domain.dto.auth.AuthResponse;
import com.finotero.domain.dto.auth.ChangePasswordRequest;
import com.finotero.domain.dto.auth.LoginRequest;
import com.finotero.domain.dto.auth.RefreshTokenRequest;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.InvalidTokenException;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.repository.UserSessionRepository;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class AuthServiceImplIntegrationTest {

    @Autowired
    private AuthService authService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private UserSessionRepository userSessionRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User createUser(Organization org, String password) {
        User user = new User();
        user.setOrganization(org);
        user.setName("Auth Tester");
        user.setEmail("auth-tester-" + UUID.randomUUID() + "@finotero.com");
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(UserRole.AGENT);
        user.setMustChangePassword(true);
        return userRepository.save(user);
    }

    private HttpServletRequest fakeRequest() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        when(request.getHeader("User-Agent")).thenReturn("integration-test");
        return request;
    }

    @Test
    void login_refresh_changePassword_logout_fullFlow() {
        Organization org = new Organization();
        org.setName("Auth Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        String originalPassword = "temp-password-123";
        User user = createUser(org, originalPassword);

        AuthResponse loginResponse = authService.login(new LoginRequest() {
            {
                setEmail(user.getEmail());
                setPassword(originalPassword);
            }
        }, fakeRequest());

        assertThat(loginResponse.getToken()).isNotBlank();
        assertThat(loginResponse.getRefreshToken()).isNotBlank();
        assertThat(loginResponse.isMustChangePassword()).isTrue();
        assertThat(userSessionRepository.findAllByUserIdAndRevokedAtIsNull(user.getId())).hasSize(1);

        String firstRefreshToken = loginResponse.getRefreshToken();

        AuthResponse refreshed = authService.refresh(new RefreshTokenRequest(firstRefreshToken));
        assertThat(refreshed.getToken()).isNotBlank();
        assertThat(refreshed.getRefreshToken()).isNotBlank().isNotEqualTo(firstRefreshToken);

        assertThatThrownBy(() -> authService.refresh(new RefreshTokenRequest(firstRefreshToken)))
                .isInstanceOf(InvalidTokenException.class);

        assertThatThrownBy(() -> authService.changePassword(
                UserPrincipal.create(user), new ChangePasswordRequest("wrong-password", "new-password-456")))
                .isInstanceOf(BadRequestException.class);

        authService.changePassword(
                UserPrincipal.create(user), new ChangePasswordRequest(originalPassword, "new-password-456"));

        User updated = userRepository.findById(user.getId()).orElseThrow();
        assertThat(passwordEncoder.matches("new-password-456", updated.getPasswordHash())).isTrue();
        assertThat(updated.getMustChangePassword()).isFalse();
        assertThat(userSessionRepository.findAllByUserIdAndRevokedAtIsNull(user.getId())).isEmpty();

        authService.logout(new RefreshTokenRequest(refreshed.getRefreshToken()));
    }
}
