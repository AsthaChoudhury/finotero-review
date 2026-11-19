package com.finotero.domain.qa;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TenantIsolationQaTest extends QaTestBase {

    private Tenant a;
    private Tenant b;
    private String bAdmin;

    @BeforeEach
    void seed() {
        a = tenant("OrgA");
        b = tenant("OrgB");
        bAdmin = bearer(b.admin);
    }

    private void expect404(MockHttpServletRequestBuilder req) throws Exception {
        mockMvc.perform(req.header("Authorization", bAdmin)).andExpect(status().isNotFound());
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder req, String body) {
        return req.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    @Test
    void readingAnotherOrgsRecordsById_is404() throws Exception {
        expect404(get("/api/v1/companies/" + a.companyId));
        expect404(get("/api/v1/deals/" + a.dealId));
        expect404(get("/api/v1/applications/" + a.applicationId));
        expect404(get("/api/v1/applications/" + a.applicationId + "/history"));
        expect404(get("/api/v1/lenders/" + a.lenderId));
        expect404(get("/api/v1/products/" + a.productId));
        expect404(get("/api/v1/users/" + a.agent.getId()));
        expect404(get("/api/v1/companies/" + a.companyId + "/documents"));
        expect404(get("/api/v1/lenders/" + a.lenderId + "/documents"));
    }

    @Test
    void changingAnotherOrgsRecords_is404_andChangesNothing() throws Exception {
        expect404(json(put("/api/v1/companies/" + a.companyId),
                "{\"name\":\"Hijacked\",\"entityType\":\"PRIVATE_LIMITED_COMPANY\"}"));
        expect404(json(put("/api/v1/deals/" + a.dealId), "{\"companyId\":\"" + b.companyId + "\"}"));
        expect404(json(put("/api/v1/applications/" + a.applicationId), "{\"lenderRemarks\":\"x\"}"));
        expect404(json(patch("/api/v1/applications/" + a.applicationId + "/status"), "{\"newStatus\":\"MANDATE\"}"));
        expect404(json(put("/api/v1/lenders/" + a.lenderId), "{\"name\":\"Hijacked\"}"));
        expect404(json(patch("/api/v1/lenders/" + a.lenderId + "/contact"), "{\"spoc\":\"x\"}"));
        expect404(json(put("/api/v1/users/" + a.agent.getId()),
                "{\"name\":\"x\",\"role\":\"AGENT\",\"isActive\":false}"));
        expect404(json(post("/api/v1/users/" + a.agent.getId() + "/reset-password"),
                "{\"temporaryPassword\":\"stolen-password\"}"));
        expect404(json(post("/api/v1/deals/" + a.dealId + "/claim"), ""));
        expect404(json(post("/api/v1/applications/" + a.applicationId + "/disbursements"),
                "{\"disbursedOn\":\"2026-01-01\",\"amount\":1}"));
        expect404(delete("/api/v1/applications/" + a.applicationId));
        expect404(delete("/api/v1/deals/" + a.dealId));
        expect404(delete("/api/v1/companies/" + a.companyId));
        expect404(delete("/api/v1/lenders/" + a.lenderId));

        String aAdmin = bearer(a.admin);
        mockMvc.perform(get("/api/v1/companies/" + a.companyId).header("Authorization", aAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("OrgA Textiles"));
        mockMvc.perform(get("/api/v1/applications/" + a.applicationId).header("Authorization", aAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("MEETING"));
    }

    @Test
    void ownRecordsCannotPointAtAnotherOrgsIds() throws Exception {
        expect404(json(post("/api/v1/applications"), "{\"dealId\":\"" + a.dealId + "\",\"lenderId\":\""
                + b.lenderId + "\",\"productId\":\"" + b.productId + "\"}"));
        expect404(json(post("/api/v1/applications"), "{\"dealId\":\"" + b.dealId + "\",\"lenderId\":\""
                + a.lenderId + "\",\"productId\":\"" + b.productId + "\"}"));
        expect404(json(put("/api/v1/applications/" + b.applicationId), "{\"lenderId\":\"" + a.lenderId + "\"}"));
        expect404(json(post("/api/v1/deals"), "{\"companyId\":\"" + a.companyId + "\"}"));
        expect404(json(put("/api/v1/deals/" + b.dealId), "{\"companyId\":\"" + b.companyId
                + "\",\"assignedToId\":\"" + a.agent.getId() + "\"}"));
        expect404(json(post("/api/v1/leads"), "{\"name\":\"x\",\"assignedToId\":\"" + a.agent.getId() + "\"}"));
        expect404(json(post("/api/v1/leads"), "{\"name\":\"x\",\"convertedDealId\":\"" + a.dealId + "\"}"));
        expect404(json(post("/api/v1/meetings"), "{\"title\":\"x\",\"meetingAt\":\"2026-11-01T10:00:00Z\","
                + "\"dealId\":\"" + a.dealId + "\"}"));
        expect404(json(post("/api/v1/communications"), "{\"channel\":\"email\",\"kind\":\"other\",\"body\":\"x\","
                + "\"companyId\":\"" + a.companyId + "\"}"));
    }

    @Test
    void listsOnlyEverContainTheCallersOrg() throws Exception {
        mockMvc.perform(get("/api/v1/companies").header("Authorization", bAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[*].id", not(hasItem(a.companyId.toString()))));
        mockMvc.perform(get("/api/v1/deals").header("Authorization", bAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[*].id", not(hasItem(a.dealId.toString()))));
        mockMvc.perform(get("/api/v1/applications?size=500").header("Authorization", bAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[*].id", not(hasItem(a.applicationId.toString()))));
        mockMvc.perform(get("/api/v1/users").header("Authorization", bAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", not(hasItem(a.agent.getId().toString()))));
        mockMvc.perform(get("/api/v1/lenders").header("Authorization", bAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[*].id", not(hasItem(a.lenderId.toString()))));
        mockMvc.perform(get("/api/v1/communications?companyId=" + a.companyId).header("Authorization", bAdmin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
    }

    @Test
    void anUnknownIdIsAlso404_soExistenceIsNotLeaked() throws Exception {
        expect404(get("/api/v1/deals/" + UUID.randomUUID()));
        expect404(get("/api/v1/applications/" + UUID.randomUUID()));
    }
}
