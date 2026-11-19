package com.finotero.domain.controller;

import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.repository.UserSessionRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.OffsetDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class LoginLockoutTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private UserSessionRepository userSessionRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private Organization org;
    private User user;

    @BeforeEach
    void seed() {
        org = new Organization();
        org.setName("Lockout Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        user = new User();
        user.setOrganization(org);
        user.setName("Riya");
        user.setEmail("lockout-" + UUID.randomUUID() + "@finotero.com");
        user.setPasswordHash(passwordEncoder.encode("right-password"));
        user.setRole(UserRole.AGENT);
        user.setMustChangePassword(false);
        user = userRepository.save(user);
    }

    @AfterEach
    void cleanUp() {
        userSessionRepository.deleteAll(userSessionRepository.findAll().stream()
                .filter(s -> s.getUser().getId().equals(user.getId())).toList());
        userRepository.deleteById(user.getId());
        organizationRepository.deleteById(org.getId());
    }

    private ResultActions login(String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + user.getEmail() + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    void fiveWrongPasswordsLockTheAccount_evenAgainstTheRightOne() throws Exception {
        for (int i = 0; i < 4; i++) {
            login("guess-" + i).andExpect(status().isUnauthorized());
        }
        login("guess-4").andExpect(status().isUnauthorized());

        login("right-password").andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(containsString("Try again in 15 minutes")));
    }

    @Test
    void aGoodSignInClearsTheCount_andTheLockEnds() throws Exception {
        for (int i = 0; i < 4; i++) {
            login("guess-" + i).andExpect(status().isUnauthorized());
        }
        login("right-password").andExpect(status().isOk());
        assertThat(userRepository.findById(user.getId()).orElseThrow().getFailedLogins()).isZero();

        User u = userRepository.findById(user.getId()).orElseThrow();
        u.setFailedLogins(5);
        u.setLockedUntil(OffsetDateTime.now().minusMinutes(1));
        userRepository.save(u);
        login("right-password").andExpect(status().isOk());
    }
}
