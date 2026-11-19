package com.finotero.domain.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.analysis.CreditAnalysisRequest;
import com.finotero.domain.dto.analysis.CreditAnalysisResponse;
import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.disbursement.DisbursementRequest;
import com.finotero.domain.dto.disbursement.DisbursementResponse;
import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.meeting.MeetingRequest;
import com.finotero.domain.dto.meeting.MeetingResponse;
import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.dto.settings.WorkspaceSettingsRequest;
import com.finotero.domain.dto.settings.WorkspaceSettingsResponse;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.repository.CompanyRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class ScheduleMoneySettingsIntegrationTest {

    @Autowired private DisbursementService disbursementService;
    @Autowired private MeetingService meetingService;
    @Autowired private WorkspaceSettingsService settingsService;
    @Autowired private CreditAnalysisService analysisService;
    @Autowired private ApplicationService applicationService;
    @Autowired private CompanyService companyService;
    @Autowired private LenderService lenderService;
    @Autowired private ProductService productService;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CompanyRepository companyRepository;
    @Autowired private DealRepository dealRepository;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DealService dealService;
    @Autowired private jakarta.persistence.EntityManager em;

    private UUID orgId;
    private User admin;
    private User agent;
    private Deal deal;
    private UUID lenderId;
    private UUID productId;

    @BeforeEach
    void seed() {
        Organization org = new Organization();
        org.setName("Schedule Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        orgId = org.getId();
        admin = user(org, UserRole.ADMIN);
        agent = user(org, UserRole.AGENT);

        UUID companyId = companyService.createCompany(
                new CompanyRequest("Acme Textiles", EntityType.PRIVATE_LIMITED_COMPANY, null, null), orgId,
                admin.getId()).id();
        deal = new Deal();
        deal.setOrganization(org);
        deal.setCompany(companyRepository.findById(companyId).orElseThrow());
        deal = dealRepository.save(deal);
        lenderId = lenderService.createLender(
                new LenderRequest("HDFC Bank", null, null, null, null, null, null, null, null, null, null), orgId,
                admin.getId()).id();
        productId = productService.createProduct(new ProductRequest("TL", "Term Loan", true), orgId).id();
    }

    private User user(Organization org, UserRole role) {
        User u = new User();
        u.setOrganization(org);
        u.setName(role + " user");
        u.setEmail(role.name().toLowerCase() + "-" + UUID.randomUUID() + "@finotero.com");
        u.setPasswordHash("x");
        u.setRole(role);
        u.setMustChangePassword(false);
        return userRepository.save(u);
    }

    private ApplicationResponseDto fileAt(ApplicationStatus target) {
        ApplicationResponseDto app = applicationService.createApplication(
                new CreateApplicationRequestDto(deal.getId(), lenderId, productId, new BigDecimal("5000000"), null,
                        null, null),
                orgId, admin.getId(), true);
        ApplicationStatus[] path = { ApplicationStatus.MANDATE, ApplicationStatus.DOCS, ApplicationStatus.LOGIN,
                ApplicationStatus.FEEDBACK, ApplicationStatus.PD, ApplicationStatus.SANCTION };
        for (ApplicationStatus s : path) {
            if (app.status() == target) {
                break;
            }
            app = applicationService.changeStatus(app.id(), new ChangeApplicationStatusRequestDto(s, null), orgId,
                    admin.getId(), true);
        }
        return app;
    }

    @Test
    void disbursements_recordedOnSanctionedFiles_andScopedToAssignee() {
        ApplicationResponseDto app = fileAt(ApplicationStatus.SANCTION);

        DisbursementResponse d = disbursementService.addDisbursement(app.id(),
                new DisbursementRequest(LocalDate.of(2026, 9, 20), new BigDecimal("2000000"), " UTR123 "),
                orgId, admin.getId(), true);
        assertThat(d.amount()).isEqualByComparingTo("2000000");
        assertThat(d.reference()).isEqualTo("UTR123");
        assertThat(disbursementService.getDisbursements(orgId, admin.getId(), true)).hasSize(1);

        assertThat(disbursementService.getDisbursements(orgId, agent.getId(), false)).isEmpty();
        assertThatThrownBy(() -> disbursementService.addDisbursement(app.id(),
                new DisbursementRequest(LocalDate.now(), BigDecimal.ONE, null), orgId, agent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);

        disbursementService.deleteDisbursement(d.id(), orgId, admin.getId(), true);
        assertThat(disbursementService.getDisbursements(orgId, admin.getId(), true)).isEmpty();
    }

    @Test
    void disbursements_refusedBeforeSanction() {
        ApplicationResponseDto app = fileAt(ApplicationStatus.MEETING);
        assertThatThrownBy(() -> disbursementService.addDisbursement(app.id(),
                new DisbursementRequest(LocalDate.now(), BigDecimal.TEN, null), orgId, admin.getId(), true))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void meetings_canStandAlone_andAgentsSeeOnlyTheirOwn() {
        MeetingResponse call = meetingService.createMeeting(new MeetingRequest("Call Ravi", OffsetDateTime.now(),
                "call", null, null, null, null), orgId, agent.getId(), false);
        assertThat(call.dealId()).isNull();
        assertThat(call.kind()).isEqualTo("call");

        MeetingResponse onDeal = meetingService.createMeeting(new MeetingRequest("HDFC credit meeting",
                OffsetDateTime.now().plusDays(1), "meeting", "bring financials", "https://meet.example/x",
                deal.getId(), lenderId), orgId, admin.getId(), true);
        assertThat(onDeal.companyName()).isEqualTo("Acme Textiles");
        assertThat(onDeal.lenderName()).isEqualTo("HDFC Bank");

        assertThat(meetingService.getMeetings(orgId, admin.getId(), true)).hasSize(2);
        assertThat(meetingService.getMeetings(orgId, agent.getId(), false)).extracting(MeetingResponse::id)
                .containsExactly(call.id());

        assertThatThrownBy(() -> meetingService.deleteMeeting(onDeal.id(), orgId, agent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
        meetingService.deleteMeeting(call.id(), orgId, agent.getId(), false);
        assertThat(meetingService.getMeetings(orgId, agent.getId(), false)).isEmpty();
    }

    @Test
    void settings_defaultUntilSaved_thenPersist() {
        WorkspaceSettingsResponse defaults = settingsService.getSettings(orgId);
        assertThat(defaults.remPushDays()).isEqualTo(3);
        assertThat(defaults.remDefaultWin()).isEqualTo("now");
        assertThat(defaults.defaultProductId()).isNull();

        settingsService.updateSettings(new WorkspaceSettingsRequest(productId, 7, "1w"), orgId);
        WorkspaceSettingsResponse saved = settingsService.getSettings(orgId);
        assertThat(saved.remPushDays()).isEqualTo(7);
        assertThat(saved.remDefaultWin()).isEqualTo("1w");
        assertThat(saved.defaultProductId()).isEqualTo(productId);
    }

    @Test
    void creditAnalyses_roundTripJson_scopedToWhoeverHoldsTheDeal() throws Exception {
        deal.setAssignedTo(agent);
        dealRepository.save(deal);
        User other = user(organizationRepository.findById(orgId).orElseThrow(), UserRole.AGENT);
        CreditAnalysisRequest req = new CreditAnalysisRequest("Acme FY26",
                deal.getId(), objectMapper.readTree("{\"revenue\": 42.5, \"company\": \"Acme\"}"),
                objectMapper.readTree("{\"icrCalc\": 2.1}"), objectMapper.readTree("[{\"t\": \"bad\"}]"), 1, 0);
        CreditAnalysisResponse saved = analysisService.createAnalysis(req, orgId, agent.getId(), false);

        CreditAnalysisResponse read = analysisService.getAnalyses(orgId, agent.getId(), false).get(0);
        assertThat(read.id()).isEqualTo(saved.id());
        assertThat(read.parsedData().get("revenue").asDouble()).isEqualTo(42.5);
        assertThat(read.insights().get(0).get("t").asText()).isEqualTo("bad");
        assertThat(read.companyId()).isEqualTo(deal.getCompany().getId());

        assertThat(analysisService.getAnalyses(orgId, other.getId(), false)).isEmpty();
        assertThat(analysisService.getAnalyses(orgId, admin.getId(), true)).hasSize(1);
        assertThatThrownBy(() -> analysisService.createAnalysis(req, orgId, other.getId(), false))
                .isInstanceOf(AccessDeniedException.class);

        CreditAnalysisResponse revised = analysisService.updateAnalysis(saved.id(), new CreditAnalysisRequest("Acme FY26",
                deal.getId(), objectMapper.readTree("{\"revenue\": 50}"), null, null, 0, 0), orgId, agent.getId(), false);
        assertThat(revised.id()).isEqualTo(saved.id());
        assertThat(revised.parsedData().get("revenue").asDouble()).isEqualTo(50);
        assertThatThrownBy(() -> analysisService.updateAnalysis(saved.id(), req, orgId, other.getId(), false))
                .isInstanceOf(AccessDeniedException.class);

        assertThatThrownBy(() -> analysisService.deleteAnalysis(saved.id(), orgId, UUID.randomUUID(), false))
                .isInstanceOf(AccessDeniedException.class);
        analysisService.deleteAnalysis(saved.id(), orgId, agent.getId(), false);
        assertThat(analysisService.getAnalyses(orgId, admin.getId(), true)).isEmpty();
    }

    @Test
    void deletingACompany_takesItsDealsFilesAndTranchesOutOfEveryList() {
        ApplicationResponseDto app = fileAt(ApplicationStatus.SANCTION);
        disbursementService.addDisbursement(app.id(),
                new DisbursementRequest(LocalDate.now(), new BigDecimal("100000"), null), orgId, admin.getId(), true);

        companyService.softDeleteCompany(deal.getCompany().getId(), orgId, admin.getId());
        em.flush();
        em.clear();

        assertThat(dealService.getAllDeals(orgId, admin.getId(), true)).isEmpty();
        assertThat(applicationService.getApplications(orgId, null, org.springframework.data.domain.Pageable.unpaged(),
                admin.getId(), true).getContent()).isEmpty();
        assertThat(disbursementService.getDisbursements(orgId, admin.getId(), true)).isEmpty();
    }

    @Test
    void deletingADeal_takesItsFilesWithIt() {
        fileAt(ApplicationStatus.MEETING);
        dealService.softDeleteDeal(deal.getId(), orgId, admin.getId(), true);
        em.flush();
        em.clear();
        assertThat(applicationService.getApplications(orgId, null, org.springframework.data.domain.Pageable.unpaged(),
                admin.getId(), true).getContent()).isEmpty();
    }
}
