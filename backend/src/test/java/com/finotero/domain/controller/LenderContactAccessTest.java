package com.finotero.domain.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.LenderRepository;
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

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class LenderContactAccessTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private UserSessionRepository userSessionRepository;
    @Autowired private LenderRepository lenderRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private Organization org;
    private User agent;
    private Lender lender;

    @BeforeEach
    void seed() {
        org = new Organization();
        org.setName("Lender Contact Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        agent = new User();
        agent.setOrganization(org);
        agent.setName("Riya");
        agent.setEmail("contact-" + UUID.randomUUID() + "@finotero.com");
        agent.setPasswordHash(passwordEncoder.encode("agent-password"));
        agent.setRole(UserRole.AGENT);
        agent.setMustChangePassword(false);
        agent = userRepository.save(agent);
        lender = new Lender();
        lender.setOrganization(org);
        lender.setName("HDFC Bank");
        lender.setCreatedBy(agent);
        lender.setUpdatedBy(agent);
        lender = lenderRepository.save(lender);
    }

    @AfterEach
    void cleanUp() {
        lenderRepository.deleteById(lender.getId());
        userSessionRepository.deleteAll(userSessionRepository.findAll().stream()
                .filter(s -> s.getUser().getId().equals(agent.getId())).toList());
        userRepository.deleteById(agent.getId());
        organizationRepository.deleteById(org.getId());
    }

    private String token() throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + agent.getEmail() + "\",\"password\":\"agent-password\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode data = objectMapper.readTree(body).get("data");
        return "Bearer " + data.get("token").asText();
    }

    @Test
    void anAgentSetsTheContact_butNotTheCommercials() throws Exception {
        String auth = token();
        mockMvc.perform(patch("/api/v1/lenders/" + lender.getId() + "/contact").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"spoc\":\"Anil Mehta\",\"email\":\"anil@hdfc.example\"}"))
                .andExpect(status().isOk());
        Lender saved = lenderRepository.findById(lender.getId()).orElseThrow();
        assertThat(saved.getSpocName()).isEqualTo("Anil Mehta");
        assertThat(saved.getSpocEmail()).isEqualTo("anil@hdfc.example");

        mockMvc.perform(put("/api/v1/lenders/" + lender.getId()).header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"HDFC Bank\",\"payoutPct\":2.5}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/lenders/" + lender.getId() + "/contact").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest());
    }
}
