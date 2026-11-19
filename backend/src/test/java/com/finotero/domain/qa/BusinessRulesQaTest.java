package com.finotero.domain.qa;

import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.StageHistoryResponseDto;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.UserSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static com.finotero.domain.enums.ApplicationStatus.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class BusinessRulesQaTest extends QaTestBase {

    @Autowired private UserSessionRepository userSessionRepository;

    private Tenant t;

    @BeforeEach
    void seed() {
        t = tenant("Rules");
    }

    private ResultActions as(User u, MockHttpServletRequestBuilder req) throws Exception {
        return mockMvc.perform(req.header("Authorization", bearer(u)));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder req, String body) {
        return req.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private void move(ApplicationStatus to) {
        applicationService.changeStatus(t.applicationId, new ChangeApplicationStatusRequestDto(to, null),
                t.orgId(), t.admin.getId(), true);
    }


    @Test
    void aFileOnHold_cannotResumeFurtherAlongThanItWas() {
        move(HOLD);
        assertThatThrownBy(() -> move(SANCTION)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> move(DISBPEND)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void aFileOnHold_canResumeWhereItLeftOff() {
        move(MANDATE);
        move(HOLD);
        move(MANDATE);
        assertThat(applicationService.getApplicationById(t.applicationId, t.orgId(), t.admin.getId(), true)
                .status()).isEqualTo(MANDATE);
    }

    @Test
    void aFileOnHold_cannotResumeAtAnEarlierStageEither() {
        move(MANDATE);
        move(DOCS);
        move(HOLD);
        assertThatThrownBy(() -> move(MANDATE)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> move(MEETING)).isInstanceOf(IllegalArgumentException.class);
        move(DOCS);
    }

    @Test
    void aFileOnHold_canStillBeDropped() {
        move(MANDATE);
        move(HOLD);
        move(CUSTREJ);
    }

    @Test
    void theHoldStageIsForgottenOnceTheFileResumes() {
        move(HOLD);
        move(MEETING);
        assertThat(applicationService.getApplicationById(t.applicationId, t.orgId(), t.admin.getId(), true)
                .holdFromStatus()).isNull();
    }

    @Test
    void aLegacyFileOnHoldWithNoRecordedStage_canResumeAnywhere(@Autowired com.finotero.domain.repository.ApplicationRepository repo) {
        var app = repo.findById(t.applicationId).orElseThrow();
        app.setStatus(HOLD);
        app.setHoldFromStatus(null);
        repo.saveAndFlush(app);
        move(SANCTION);
    }

    @Test
    void settledFilesAreFinal() {
        move(REJECTED);
        for (ApplicationStatus to : ApplicationStatus.values()) {
            assertThatThrownBy(() -> move(to)).as("REJECTED -> " + to).isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void stagesCannotBeSkippedForward() {
        assertThatThrownBy(() -> move(LOGIN)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> move(SANCTION)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> move(DISBURSED)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> move(MEETING)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void everyMoveIsRecordedInTheHistory_newestFirst() {
        move(MANDATE);
        move(DOCS);
        move(LOGIN);
        List<StageHistoryResponseDto> h = applicationService.getStageHistory(t.applicationId, t.orgId(),
                t.admin.getId(), true);
        assertThat(h).extracting(StageHistoryResponseDto::toStatus).containsExactly(LOGIN, DOCS, MANDATE, MEETING);
        assertThat(h.get(0).fromStatus()).isEqualTo(DOCS);
    }

    @Test
    void aDeletedFileCanNoLongerBeMovedOrRead() throws Exception {
        as(t.admin, delete("/api/v1/applications/" + t.applicationId)).andExpect(status().isOk());
        as(t.admin, json(patch("/api/v1/applications/" + t.applicationId + "/status"), "{\"newStatus\":\"MANDATE\"}"))
                .andExpect(status().isNotFound());
        as(t.admin, delete("/api/v1/applications/" + t.applicationId)).andExpect(status().isNotFound());
    }

    @Test
    void aSecondLiveFileForTheSameDealLenderAndProduct_isRefused_butOneAfterRejectionIsAllowed() throws Exception {
        String body = "{\"dealId\":\"" + t.dealId + "\",\"lenderId\":\"" + t.lenderId + "\",\"productId\":\""
                + t.productId + "\"}";
        as(t.admin, json(post("/api/v1/applications"), body)).andExpect(status().isBadRequest());
        move(REJECTED);
        as(t.admin, json(post("/api/v1/applications"), body)).andExpect(status().isCreated());
    }


    @Test
    void anAgentCannotCreateALeadForSomeoneElse() throws Exception {
        User other = user(t.org, UserRole.AGENT, "Other", "other-password");
        as(t.agent, json(post("/api/v1/leads"), "{\"name\":\"Walk-in\",\"assignedToId\":\"" + other.getId() + "\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void anAgentsNewLead_showsUpInTheirOwnList() throws Exception {
        String body = as(t.agent, json(post("/api/v1/leads"), "{\"name\":\"Walk-in " + UUID.randomUUID() + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = com.jayway.jsonpath.JsonPath.read(body, "$.data.id");
        as(t.agent, get("/api/v1/leads")).andExpect(status().isOk()).andExpect(jsonPath("$.data[*].id", hasItem(id)));
    }

    @Test
    void anAgentCannotCreateALeadAlreadyLinkedToADeal() throws Exception {
        as(t.agent, json(post("/api/v1/leads"), "{\"name\":\"x\",\"stage\":\"CONVERTED\",\"convertedDealId\":\""
                + t.dealId + "\"}")).andExpect(status().isForbidden());
    }

    @Test
    void aLeadWithAnUnknownStage_is400() throws Exception {
        as(t.admin, json(post("/api/v1/leads"), "{\"name\":\"x\",\"stage\":\"converted-ish\"}"))
                .andExpect(status().isBadRequest());
    }


    private static final String COMPANY = "{\"name\":\"Renamed Textiles\",\"entityType\":\"PRIVATE_LIMITED_COMPANY\"}";

    @Test
    void anAgentCanEditACustomerTheyHoldADealFor() throws Exception {
        as(t.agent, json(put("/api/v1/companies/" + t.companyId), COMPANY)).andExpect(status().isOk());
    }

    @Test
    void anAgentCannotEditSomeoneElsesCustomer() throws Exception {
        User other = user(t.org, UserRole.AGENT, "Other", "other-password");
        as(other, json(put("/api/v1/companies/" + t.companyId), COMPANY)).andExpect(status().isForbidden());
    }

    @Test
    void anAgentLosesEditAccessWhenTheirDealIsReleased() throws Exception {
        as(t.agent, post("/api/v1/deals/" + t.dealId + "/release")).andExpect(status().isOk());
        as(t.agent, json(put("/api/v1/companies/" + t.companyId), COMPANY)).andExpect(status().isForbidden());
    }

    @Test
    void anAdminCanEditAnyCustomer() throws Exception {
        as(t.admin, json(put("/api/v1/companies/" + t.companyId), COMPANY)).andExpect(status().isOk());
    }


    private String deal(String extra) {
        return "{\"companyId\":\"" + t.companyId + "\"," + extra + "}";
    }

    @Test
    void aDealCannotAskForANegativeAmount() throws Exception {
        as(t.admin, json(post("/api/v1/deals"), deal("\"amountRequested\":-5000000"))).andExpect(status().isBadRequest());
    }

    @Test
    void aMandateFeeMustBeAPercentage() throws Exception {
        as(t.admin, json(post("/api/v1/deals"), deal("\"mandateFeePct\":150"))).andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/deals"), deal("\"mandateFeePct\":-1"))).andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/deals"), deal("\"mandateValidityMonths\":-3"))).andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/deals"), deal("\"mandateMinFee\":-1"))).andExpect(status().isBadRequest());
    }

    @Test
    void aLenderPayoutMustBeAPercentage() throws Exception {
        as(t.admin, json(post("/api/v1/lenders"), "{\"name\":\"Neg Bank\",\"payoutPct\":-2}"))
                .andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/lenders"), "{\"name\":\"Big Bank\",\"payoutPct\":250}"))
                .andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/lenders"), "{\"name\":\"Old Bank\",\"agrValidityM\":-12}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aLeadsEmailMustBeAnEmail() throws Exception {
        as(t.admin, json(post("/api/v1/leads"), "{\"name\":\"x\",\"email\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void fileAndTrancheAmountsCannotBeNegativeOrZero() throws Exception {
        as(t.admin, json(put("/api/v1/applications/" + t.applicationId), "{\"loggedAmount\":-1}"))
                .andExpect(status().isBadRequest());
        as(t.admin, json(put("/api/v1/applications/" + t.applicationId), "{\"sanctionedAmount\":-1}"))
                .andExpect(status().isBadRequest());
        move(MANDATE); move(DOCS); move(LOGIN); move(FEEDBACK); move(PD); move(SANCTION);
        as(t.admin, json(post("/api/v1/applications/" + t.applicationId + "/disbursements"),
                "{\"disbursedOn\":\"2026-10-01\",\"amount\":0}")).andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/applications/" + t.applicationId + "/disbursements"),
                "{\"disbursedOn\":\"2026-10-01\",\"amount\":1.5}")).andExpect(status().isCreated());
    }


    @Test
    void anAdminCannotDemoteOrDeactivateThemselves() throws Exception {
        as(t.admin, json(put("/api/v1/users/" + t.admin.getId()), "{\"name\":\"A\",\"role\":\"AGENT\",\"isActive\":true}"))
                .andExpect(status().isBadRequest());
        as(t.admin, json(put("/api/v1/users/" + t.admin.getId()), "{\"name\":\"A\",\"role\":\"ADMIN\",\"isActive\":false}"))
                .andExpect(status().isBadRequest());
        as(t.admin, json(post("/api/v1/users/" + t.admin.getId() + "/reset-password"),
                "{\"temporaryPassword\":\"12345678\"}")).andExpect(status().isBadRequest());
    }

    @Test
    void aNewUserMustChangeTheirPassword_andDuplicatesAreRefused() throws Exception {
        String email = "new-" + UUID.randomUUID() + "@finotero.com";
        String body = "{\"name\":\"New\",\"email\":\"" + email + "\",\"role\":\"AGENT\",\"temporaryPassword\":\"12345678\"}";
        as(t.admin, json(post("/api/v1/users"), body)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.mustChangePassword").value(true));
        as(t.admin, json(post("/api/v1/users"), body)).andExpect(status().isConflict());
        as(t.admin, json(post("/api/v1/users"), "{\"name\":\"New\",\"email\":\"x@y.com\",\"role\":\"AGENT\","
                + "\"temporaryPassword\":\"short\"}")).andExpect(status().isBadRequest());
    }

    @Test
    void aPasswordReset_unlocksTheAccount_andEndsItsSessions() throws Exception {
        t.agent.setFailedLogins(9);
        t.agent.setLockedUntil(OffsetDateTime.now().plusMinutes(10));
        userRepository.saveAndFlush(t.agent);
        mockMvc.perform(json(post("/api/auth/login"),
                "{\"email\":\"" + t.agent.getEmail() + "\",\"password\":\"agent-password\"}"))
                .andExpect(status().isTooManyRequests());

        as(t.admin, json(post("/api/v1/users/" + t.agent.getId() + "/reset-password"),
                "{\"temporaryPassword\":\"temporary-123\"}")).andExpect(status().isOk());

        mockMvc.perform(json(post("/api/auth/login"),
                "{\"email\":\"" + t.agent.getEmail() + "\",\"password\":\"temporary-123\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.mustChangePassword").value(true));
        assertThat(userSessionRepository.findAllByUserIdAndRevokedAtIsNull(t.agent.getId())).hasSize(1);
    }
}
