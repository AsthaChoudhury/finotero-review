package com.finotero.domain.qa;

import com.finotero.domain.controller.DealController;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.security.JwtUtils;
import com.finotero.domain.security.UserDetailsServiceImpl;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.DealService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(DealController.class)
@AutoConfigureMockMvc(addFilters = false)
class ConflictMappingQaTest {

    @Autowired private MockMvc mockMvc;
    @MockBean private UserDetailsServiceImpl userDetailsService;
    @MockBean private JwtUtils jwtUtils;
    @MockBean private com.finotero.domain.repository.UserSessionRepository userSessionRepository;
    @MockBean private DealService dealService;
    @MockBean private com.finotero.domain.service.drive.DealDriveService dealDriveService;

    @BeforeEach
    void signIn() {
        UserPrincipal p = new UserPrincipal(UUID.randomUUID(), UUID.randomUUID(), "a@b.com", "x", true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(p, null, p.getAuthorities()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void anOptimisticLockFailure_is409() throws Exception {
        when(dealService.claimDeal(any(), any(), any(), anyBoolean()))
                .thenThrow(new ObjectOptimisticLockingFailureException(Deal.class, UUID.randomUUID()));
        mockMvc.perform(post("/api/v1/deals/" + UUID.randomUUID() + "/claim")).andExpect(status().isConflict());
    }

    @Test
    void aUniqueConstraintViolation_is409() throws Exception {
        when(dealService.claimDeal(any(), any(), any(), anyBoolean()))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint"));
        mockMvc.perform(post("/api/v1/deals/" + UUID.randomUUID() + "/claim")).andExpect(status().isConflict());
    }
}
