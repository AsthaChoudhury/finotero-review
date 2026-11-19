package com.finotero.domain.qa;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AuthSecurityQaTest extends QaTestBase {

    @Autowired private ObjectMapper objectMapper;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    private Tenant t;

    @BeforeEach
    void seed() {
        t = tenant("Auth");
    }

    private ResultActions as(String auth, MockHttpServletRequestBuilder req) throws Exception {
        return mockMvc.perform(auth == null ? req : req.header("Authorization", auth));
    }

    private ResultActions login(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"));
    }

    private JsonNode loginOk(String email, String password) throws Exception {
        String body = login(email, password).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        return objectMapper.readTree(body).get("data");
    }

    private ResultActions refresh(String refreshToken) throws Exception {
        return mockMvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + refreshToken + "\"}"));
    }


    @Test
    void missingMalformedForgedOrExpiredTokens_are401() throws Exception {
        String good = jwtUtils.generateJwtToken(com.finotero.domain.security.UserPrincipal.create(t.admin),
                liveSession(t.admin));
        String[] parts = good.split("\\.");
        byte[] key = Decoders.BASE64.decode(jwtSecret);

        String expired = Jwts.builder().subject(t.admin.getEmail())
                .issuedAt(new Date(System.currentTimeMillis() - 3_600_000))
                .expiration(new Date(System.currentTimeMillis() - 1_000))
                .signWith(Keys.hmacShaKeyFor(key)).compact();
        String otherKey = Jwts.builder().subject(t.admin.getEmail())
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(new byte[64])).compact();
        String unsigned = b64("{\"alg\":\"none\"}") + "." + parts[1] + ".";
        String swappedPayload = parts[0] + "." + b64("{\"sub\":\"" + t.agent.getEmail() + "\"}") + "." + parts[2];
        String tamperedSig = parts[0] + "." + parts[1] + "." + parts[2].substring(0, parts[2].length() - 2)
                + (parts[2].endsWith("AA") ? "BB" : "AA");
        String unknownUser = Jwts.builder().subject("ghost-" + UUID.randomUUID() + "@finotero.com")
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(key)).compact();

        as(null, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer", get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Basic abc", get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer not.a.jwt", get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + expired, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + otherKey, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + unsigned, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + swappedPayload, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + tamperedSig, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + unknownUser, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        String noSession = Jwts.builder().subject(t.admin.getEmail())
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(key)).compact();
        as("Bearer " + noSession, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        String someoneElsesSession = jwtUtils.generateJwtToken(
                com.finotero.domain.security.UserPrincipal.create(t.agent), liveSession(t.admin));
        as("Bearer " + someoneElsesSession, get("/api/v1/companies")).andExpect(status().isUnauthorized());
        as("Bearer " + good, get("/api/v1/companies")).andExpect(status().isOk());
    }

    private static String b64(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void aDeactivatedUsersStillValidToken_isRefusedImmediately() throws Exception {
        String token = bearer(t.agent);
        t.agent.setIsActive(false);
        userRepository.saveAndFlush(t.agent);
        as(token, get("/api/v1/deals")).andExpect(status().isUnauthorized());
    }

    @Test
    void aDemotedAdmin_losesAdminEndpointsOnTheNextRequest() throws Exception {
        String token = bearer(t.admin);
        as(token, get("/api/v1/users")).andExpect(status().isOk());
        t.admin.setRole(UserRole.AGENT);
        userRepository.saveAndFlush(t.admin);
        as(token, get("/api/v1/users")).andExpect(status().isForbidden());
    }


    @Test
    void agentsAreRefusedEveryAdminOnlyEndpoint() throws Exception {
        String agent = bearer(t.agent);
        UUID any = UUID.randomUUID();
        as(agent, get("/api/v1/users")).andExpect(status().isForbidden());
        as(agent, post("/api/v1/users").contentType(MediaType.APPLICATION_JSON).content(
                "{\"name\":\"x\",\"email\":\"x@y.com\",\"role\":\"ADMIN\",\"temporaryPassword\":\"12345678\"}"))
                .andExpect(status().isForbidden());
        as(agent, post("/api/v1/users/" + t.admin.getId() + "/reset-password")
                .contentType(MediaType.APPLICATION_JSON).content("{\"temporaryPassword\":\"12345678\"}"))
                .andExpect(status().isForbidden());
        as(agent, post("/api/v1/lenders").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}"))
                .andExpect(status().isForbidden());
        as(agent, delete("/api/v1/lenders/" + t.lenderId)).andExpect(status().isForbidden());
        as(agent, post("/api/v1/products").contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"X\",\"name\":\"x\"}")).andExpect(status().isForbidden());
        as(agent, delete("/api/v1/companies/" + t.companyId)).andExpect(status().isForbidden());
        as(agent, get("/api/v1/imports")).andExpect(status().isForbidden());
        as(agent, put("/api/v1/settings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"remPushDays\":5,\"remDefaultWin\":\"now\"}")).andExpect(status().isForbidden());
        as(agent, put("/api/v1/leads/" + any).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}"))
                .andExpect(status().isForbidden());
        as(agent, post("/api/v1/leads/" + any + "/convert").contentType(MediaType.APPLICATION_JSON)
                .content("{\"entityType\":\"PRIVATE_LIMITED_COMPANY\"}")).andExpect(status().isForbidden());
        as(agent, get("/api/v1/lead-change-requests/pending")).andExpect(status().isForbidden());
        as(agent, post("/api/v1/doc-checklist-items").contentType(MediaType.APPLICATION_JSON)
                .content("{\"docName\":\"x\"}")).andExpect(status().isForbidden());
    }

    @Test
    void anAgentCannotReachAnotherAgentsDealOrFile() throws Exception {
        User other = user(t.org, UserRole.AGENT, "Other", "other-password");
        String auth = bearer(other);
        as(auth, get("/api/v1/deals/" + t.dealId)).andExpect(status().isForbidden());
        as(auth, get("/api/v1/applications/" + t.applicationId)).andExpect(status().isForbidden());
        as(auth, patch("/api/v1/applications/" + t.applicationId + "/status")
                .contentType(MediaType.APPLICATION_JSON).content("{\"newStatus\":\"MANDATE\"}"))
                .andExpect(status().isForbidden());
        as(auth, delete("/api/v1/applications/" + t.applicationId)).andExpect(status().isForbidden());
        as(auth, delete("/api/v1/deals/" + t.dealId)).andExpect(status().isForbidden());
        as(auth, post("/api/v1/deals/" + t.dealId + "/release")).andExpect(status().isForbidden());
    }


    @Test
    void aUserWhoMustChangeTheirPassword_canOnlyChangeIt() throws Exception {
        t.agent.setMustChangePassword(true);
        userRepository.saveAndFlush(t.agent);
        String token = bearer(t.agent);

        as(token, get("/api/auth/me")).andExpect(status().isOk());
        as(token, get("/api/v1/companies")).andExpect(status().isForbidden());
        as(token, get("/api/v1/deals")).andExpect(status().isForbidden());
    }


    @Test
    void aRefreshTokenWorksOnce_andNotAfterLogout() throws Exception {
        JsonNode first = loginOk(t.agent.getEmail(), "agent-password");
        String rt1 = first.get("refreshToken").asText();

        String body = refresh(rt1).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String rt2 = objectMapper.readTree(body).get("data").get("refreshToken").asText();
        refresh(rt1).andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + rt2 + "\"}")).andExpect(status().isOk());
        refresh(rt2).andExpect(status().isUnauthorized());
        refresh("garbage").andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void anAccessToken_stopsWorkingTheMomentItsSessionLogsOut() throws Exception {
        JsonNode session = loginOk(t.agent.getEmail(), "agent-password");
        String bearer = "Bearer " + session.get("token").asText();
        as(bearer, get("/api/auth/me")).andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + session.get("refreshToken").asText() + "\"}"))
                .andExpect(status().isOk());
        as(bearer, get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void aDeactivatedUsersRefreshToken_isRefused() throws Exception {
        String rt = loginOk(t.agent.getEmail(), "agent-password").get("refreshToken").asText();
        t.agent.setIsActive(false);
        userRepository.saveAndFlush(t.agent);
        refresh(rt).andExpect(status().isUnauthorized());
    }


    @Test
    void changingYourPassword_keepsYourOwnSessionAlive() throws Exception {
        JsonNode s = loginOk(t.agent.getEmail(), "agent-password");
        as("Bearer " + s.get("token").asText(), post("/api/auth/change-password")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"agent-password\",\"newPassword\":\"brand-new-password\"}"))
                .andExpect(status().isOk());

        refresh(s.get("refreshToken").asText()).andExpect(status().isOk());
    }

    @Test
    void changingYourPassword_endsYourOtherSessions() throws Exception {
        JsonNode laptop = loginOk(t.agent.getEmail(), "agent-password");
        JsonNode phone = loginOk(t.agent.getEmail(), "agent-password");
        as("Bearer " + laptop.get("token").asText(), post("/api/auth/change-password")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"agent-password\",\"newPassword\":\"brand-new-password\"}"))
                .andExpect(status().isOk());
        refresh(phone.get("refreshToken").asText()).andExpect(status().isUnauthorized());
        login(t.agent.getEmail(), "agent-password").andExpect(status().isUnauthorized());
        login(t.agent.getEmail(), "brand-new-password").andExpect(status().isOk());
    }

    @Test
    void aWrongCurrentPassword_isA400_notAnExpiredSession() throws Exception {
        as(bearer(t.agent), post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"nope\",\"newPassword\":\"brand-new-password\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("Current password")));
    }

    @Test
    void aTooShortNewPassword_isRejected() throws Exception {
        as(bearer(t.agent), post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"agent-password\",\"newPassword\":\"1234567\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Use at least 8 characters"));
    }


    @Test
    void loginRejectsMissingOrInvalidFields_with400() throws Exception {
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        login("not-an-email", "x").andExpect(status().isBadRequest());
        login(t.agent.getEmail(), "").andExpect(status().isBadRequest());
    }

    @Test
    void anUnknownEmailAndAWrongPassword_lookTheSame() throws Exception {
        login("nobody-" + UUID.randomUUID() + "@finotero.com", "x").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
        login(t.agent.getEmail(), "wrong").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    @Test
    void aDeactivatedAccount_doesNotRevealItselfToAWrongPassword() throws Exception {
        t.agent.setIsActive(false);
        userRepository.saveAndFlush(t.agent);
        login(t.agent.getEmail(), "wrong").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    @Test
    void aDeactivatedAccount_withTheRightPassword_isToldItIsDeactivated() throws Exception {
        t.agent.setIsActive(false);
        userRepository.saveAndFlush(t.agent);
        login(t.agent.getEmail(), "agent-password").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(containsString("deactivated")));
    }

    @Test
    void loginIgnoresEmailCase() throws Exception {
        login(t.agent.getEmail().toUpperCase(), "agent-password").andExpect(status().isOk());
    }

    @Test
    void aSecondUserWithTheSameEmailInADifferentCase_isAConflict() throws Exception {
        as(bearer(t.admin), post("/api/v1/users").contentType(MediaType.APPLICATION_JSON).content(
                "{\"name\":\"Dup\",\"email\":\"" + t.agent.getEmail().toUpperCase()
                        + "\",\"role\":\"AGENT\",\"temporaryPassword\":\"12345678\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void theLoginResponseNeverCarriesThePasswordHash() throws Exception {
        login(t.agent.getEmail(), "agent-password").andExpect(status().isOk())
                .andExpect(jsonPath("$..passwordHash").isEmpty())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .string(not(containsString(t.agent.getPasswordHash()))));
        as(bearer(t.admin), get("/api/v1/users")).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .string(not(containsString("$2a$"))));
    }
}
