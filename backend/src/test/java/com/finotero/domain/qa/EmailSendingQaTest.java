package com.finotero.domain.qa;

import com.finotero.domain.repository.CommunicationRepository;
import jakarta.mail.Address;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = { "spring.mail.host=smtp.test.local", "app.mail.from=team@finotero.ai" })
@AutoConfigureMockMvc
@Transactional
class EmailSendingQaTest extends QaTestBase {

    @MockBean private JavaMailSender mailSender;
    @Autowired private CommunicationRepository communicationRepository;

    private Tenant t;

    @BeforeEach
    void setUp() {
        t = tenant("Mail");
        when(mailSender.createMimeMessage()).thenAnswer(i -> new JavaMailSenderImpl().createMimeMessage());
    }

    private String email(UUID dealId, String to, String subject) {
        return "{\"channel\":\"email\",\"kind\":\"docs\",\"dealId\":\"" + dealId + "\",\"recipient\":\"" + to
                + "\",\"subject\":\"" + subject + "\",\"body\":\"Please share <b>GST</b> returns.\"}";
    }

    @Test
    void anAgentSendsFromTheWorkspaceAddress_withRepliesComingBackToThem() throws Exception {
        mockMvc.perform(get("/api/v1/communications/email/status").header("Authorization", bearer(t.agent)))
                .andExpect(jsonPath("$.data.enabled").value(true));

        mockMvc.perform(post("/api/v1/communications/email").header("Authorization", bearer(t.agent))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(email(t.dealId, "cfo@textiles.in, accounts@textiles.in", "Documents\\nBcc: x@evil.com")))
                .andExpect(status().isCreated());

        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(sent.capture());
        MimeMessage m = sent.getValue();
        InternetAddress from = (InternetAddress) m.getFrom()[0];
        assertThat(from.getAddress()).isEqualTo("team@finotero.ai");
        assertThat(from.getPersonal()).isEqualTo(t.agent.getName() + " via Finotero");
        assertThat(((InternetAddress) m.getReplyTo()[0]).getAddress()).isEqualTo(t.agent.getEmail());
        assertThat(m.getAllRecipients()).extracting(Address::toString)
                .containsExactly("cfo@textiles.in", "accounts@textiles.in");
        assertThat(m.getSubject()).isEqualTo("Documents Bcc: x@evil.com");
        assertThat(m.getHeader("Bcc")).isNull();
        assertThat(m.getContentType()).startsWith("text/plain");
        assertThat(communicationRepository.findForCompany(t.orgId(), t.companyId)).hasSize(1);
    }

    @Test
    void nothingIsSentOrLogged_forSomeoneElsesDeal_aBadAddress_orAFailedSend() throws Exception {
        UUID adminsDeal = dealService.createDeal(dealRequest(t.companyId, t.admin.getId()), t.orgId(),
                t.admin.getId(), true).id();
        mockMvc.perform(post("/api/v1/communications/email").header("Authorization", bearer(t.agent))
                        .contentType(MediaType.APPLICATION_JSON).content(email(adminsDeal, "cfo@textiles.in", "Hi")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/communications/email").header("Authorization", bearer(t.agent))
                        .contentType(MediaType.APPLICATION_JSON).content(email(t.dealId, "not-an-email", "Hi")))
                .andExpect(status().isBadRequest());
        verify(mailSender, never()).send(any(MimeMessage.class));

        doThrow(new MailSendException("connection refused")).when(mailSender).send(any(MimeMessage.class));
        mockMvc.perform(post("/api/v1/communications/email").header("Authorization", bearer(t.agent))
                        .contentType(MediaType.APPLICATION_JSON).content(email(t.dealId, "cfo@textiles.in", "Hi")))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value("The email couldn't be sent. Please try again in a moment."));
        assertThat(communicationRepository.findForCompany(t.orgId(), t.companyId)).isEmpty();
    }
}
