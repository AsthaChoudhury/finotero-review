package com.finotero.domain.qa;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.entity.Lead;
import com.finotero.domain.repository.LeadRepository;
import com.finotero.domain.service.ImportService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.util.UUID;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ErrorContractQaTest extends QaTestBase {

    @Autowired private ImportService importService;
    @Autowired private LeadRepository leadRepository;
    @Autowired private ObjectMapper objectMapper;

    private Tenant t;
    private String admin;

    @BeforeEach
    void seed() {
        t = tenant("Errors");
        admin = bearer(t.admin);
    }

    private ResultActions send(MockHttpServletRequestBuilder req) throws Exception {
        return mockMvc.perform(req.header("Authorization", admin));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder req, String body) {
        return req.contentType(MediaType.APPLICATION_JSON).content(body);
    }


    @Test
    void malformedJson_is400() throws Exception {
        send(json(post("/api/v1/companies"), "{\"name\": \"Acme\", ")).andExpect(status().isBadRequest());
    }

    @Test
    void anUnknownEnumValueInTheBody_is400() throws Exception {
        send(json(patch("/api/v1/applications/" + t.applicationId + "/status"), "{\"newStatus\":\"BOGUS\"}"))
                .andExpect(status().isBadRequest());
        send(json(post("/api/v1/companies"), "{\"name\":\"Acme\",\"entityType\":\"LLC\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aWronglyTypedFieldInTheBody_is400() throws Exception {
        send(json(post("/api/v1/applications"),
                "{\"dealId\":\"not-a-uuid\",\"lenderId\":\"" + t.lenderId + "\",\"productId\":\"" + t.productId + "\"}"))
                .andExpect(status().isBadRequest());
        send(json(post("/api/v1/meetings"), "{\"title\":\"x\",\"meetingAt\":\"tomorrow\"}"))
                .andExpect(status().isBadRequest());
        send(json(put("/api/v1/applications/" + t.applicationId), "{\"loggedAmount\":\"lots\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aBadIdInThePath_is400() throws Exception {
        send(get("/api/v1/deals/not-a-uuid")).andExpect(status().isBadRequest());
        send(delete("/api/v1/companies/123")).andExpect(status().isBadRequest());
    }

    @Test
    void aBadQueryParameter_is400() throws Exception {
        send(get("/api/v1/applications?status=BOGUS")).andExpect(status().isBadRequest());
        send(get("/api/v1/communications")).andExpect(status().isBadRequest());
    }

    @Test
    void anUnknownRoute_is404() throws Exception {
        send(get("/api/v1/no-such-thing")).andExpect(status().isNotFound());
    }

    @Test
    void theWrongContentType_is415() throws Exception {
        send(post("/api/v1/companies").contentType(MediaType.TEXT_PLAIN).content("name=Acme"))
                .andExpect(status().isUnsupportedMediaType());
    }

    @Test
    void aMissingBody_is400() throws Exception {
        send(post("/api/v1/companies").contentType(MediaType.APPLICATION_JSON)).andExpect(status().isBadRequest());
    }

    @Test
    void validationFailures_are400_withTheFieldMessage() throws Exception {
        send(json(post("/api/v1/companies"), "{\"name\":\"\",\"entityType\":\"PRIVATE_LIMITED_COMPANY\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Company name is required"));
        send(json(patch("/api/v1/applications/" + t.applicationId + "/status"), "{\"newStatus\":\"DISBURSED\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("Invalid status transition")));
    }


    @Test
    void anImportWithNoFile_is400() throws Exception {
        send(multipart("/api/v1/imports/preview")).andExpect(status().isBadRequest());
    }

    @Test
    void anImportOfSomethingThatIsNotAWorkbook_is400() throws Exception {
        MockMultipartFile junk = new MockMultipartFile("file", "book.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "not a workbook".getBytes());
        send(multipart("/api/v1/imports/preview").file(junk)).andExpect(status().isBadRequest())
                .andExpect(content().string(not(containsString("org.apache"))));
    }


    @Test
    void committingAnImportTwice_is409_andImportsNothingTheSecondTime() throws Exception {
        UUID batchId = importService.preview(t.orgId(), t.admin.getId(), "book.xlsx",
                new ByteArrayInputStream(QaWorkbooks.techDump("Second Commit Foods " + UUID.randomUUID()))).id();
        send(post("/api/v1/imports/" + batchId + "/commit")).andExpect(status().isOk());
        send(post("/api/v1/imports/" + batchId + "/commit")).andExpect(status().isConflict());
        send(delete("/api/v1/imports/" + batchId)).andExpect(status().isConflict());
    }

    @Test
    void decidingAChangeRequestTwice_is409() throws Exception {
        Lead lead = new Lead();
        lead.setOrganization(t.org);
        lead.setName("Lead");
        lead.setAssignedTo(t.agent);
        lead.setStage(com.finotero.domain.enums.LeadStage.NEW);
        lead = leadRepository.saveAndFlush(lead);

        String created = mockMvc.perform(json(post("/api/v1/leads/" + lead.getId() + "/change-requests"),
                        "{\"stage\":\"CONTACTED\"}").header("Authorization", bearer(t.agent)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = objectMapper.readTree(created).get("data").get("id").asText();

        send(json(post("/api/v1/lead-change-requests/" + id + "/decide"), "{\"approve\":true}"))
                .andExpect(status().isOk());
        send(json(post("/api/v1/lead-change-requests/" + id + "/decide"), "{\"approve\":false}"))
                .andExpect(status().isConflict());
    }

    @Test
    void claimingADealSomeoneElseHas_is409() throws Exception {
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/claim")
                        .header("Authorization", bearer(user(t.org, com.finotero.domain.enums.UserRole.AGENT,
                                "Late", "late-password"))))
                .andExpect(status().isConflict());
    }


    @Test
    void errorBodiesNeverEchoInternalClassNames() throws Exception {
        send(get("/api/v1/applications?status=BOGUS"))
                .andExpect(content().string(not(containsString("com.finotero"))))
                .andExpect(content().string(not(containsString("java."))));
    }
}
