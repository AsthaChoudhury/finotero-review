package com.finotero.domain.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.security.JwtUtils;
import com.finotero.domain.security.UserDetailsServiceImpl;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.ApplicationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(ApplicationController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import(UserDetailsServiceImpl.class)
class ApplicationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private com.finotero.domain.repository.UserSessionRepository userSessionRepository;

    @MockBean
    private UserDetailsServiceImpl userDetailsService;

    @MockBean
    private JwtUtils jwtUtils;

    @MockBean
    private ApplicationService applicationService;

    private UserPrincipal mockPrincipal;
    private UUID orgId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        orgId = UUID.randomUUID();
        userId = UUID.randomUUID();
        mockPrincipal = new UserPrincipal(userId, orgId, "test@finotero.com", "password", true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(mockPrincipal, null, mockPrincipal.getAuthorities()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("POST /api/applications - 201 Created")
    void createApplication_ReturnsCreated() throws Exception {
        CreateApplicationRequestDto request = new CreateApplicationRequestDto(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                new BigDecimal("100000.00"), "Note", "Next Step", LocalDate.now());

        mockMvc.perform(post("/api/applications")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("PATCH /api/applications/{id}/status - 200 OK")
    void changeStatus_ReturnsOk() throws Exception {
        UUID appId = UUID.randomUUID();
        ChangeApplicationStatusRequestDto request = new ChangeApplicationStatusRequestDto(
                ApplicationStatus.MANDATE, "Status update");

        mockMvc.perform(patch("/api/applications/" + appId + "/status")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("DELETE /api/applications/{id} - 200 with ApiResponse")
    void deleteApplication_ReturnsNoContent() throws Exception {
        UUID appId = UUID.randomUUID();
        doNothing().when(applicationService).deleteApplication(eq(appId), any(UUID.class), any(UUID.class),
                        any(Boolean.class));

        mockMvc.perform(delete("/api/applications/" + appId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}