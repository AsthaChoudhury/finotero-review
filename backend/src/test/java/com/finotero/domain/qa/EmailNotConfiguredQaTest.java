package com.finotero.domain.qa;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class EmailNotConfiguredQaTest extends QaTestBase {

    @Test
    void withoutAMailServer_emailIsReportedOff_andSendingIsRefused() throws Exception {
        Tenant t = tenant("NoMail");
        mockMvc.perform(get("/api/v1/communications/email/status").header("Authorization", bearer(t.agent)))
                .andExpect(jsonPath("$.data.enabled").value(false));
        mockMvc.perform(post("/api/v1/communications/email").header("Authorization", bearer(t.agent))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channel\":\"email\",\"kind\":\"docs\",\"dealId\":\"" + t.dealId
                                + "\",\"recipient\":\"cfo@textiles.in\",\"subject\":\"Hi\",\"body\":\"Hello\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Sending email from Finotero isn't set up yet"));
    }
}
