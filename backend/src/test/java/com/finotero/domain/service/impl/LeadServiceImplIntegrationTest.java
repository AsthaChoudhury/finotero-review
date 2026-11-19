package com.finotero.domain.service.impl;

import com.finotero.domain.dto.company.CompanyResponse;
import com.finotero.domain.dto.deal.DealResponse;
import com.finotero.domain.dto.lead.ConvertLeadRequest;
import com.finotero.domain.dto.lead.ConvertLeadResponse;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lead.LeadResponse;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CompanyService;
import com.finotero.domain.service.DealService;
import com.finotero.domain.service.LeadService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class LeadServiceImplIntegrationTest {

    @Autowired
    private LeadService leadService;
    @Autowired
    private CompanyService companyService;
    @Autowired
    private DealService dealService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;

    private Organization org;
    private User admin;
    private User agent;
    private User otherAgent;

    private void seed() {
        if (org != null) {
            return;
        }
        org = new Organization();
        org.setName("Lead Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        admin = newUser(UserRole.ADMIN);
        agent = newUser(UserRole.AGENT);
        otherAgent = newUser(UserRole.AGENT);
    }

    private User newUser(UserRole role) {
        User user = new User();
        user.setOrganization(org);
        user.setName(role + " " + UUID.randomUUID());
        user.setEmail("lead-test-" + UUID.randomUUID() + "@finotero.com");
        user.setPasswordHash("x");
        user.setRole(role);
        user.setMustChangePassword(false);
        return userRepository.save(user);
    }

    @Test
    void createLead_minimalFields_leavesUnassigned() {
        seed();
        LeadRequest request = new LeadRequest("Ravi Kumar", "Ravi Traders", "9990001111", null, "referral",
                null, null, null, null, null, null);

        LeadResponse created = leadService.createLead(request, org.getId(), admin.getId(), true);
        assertThat(created.id()).isNotNull();
        assertThat(created.stage()).isEqualTo("NEW");
        assertThat(created.assignedToId()).isNull();
    }

    @Test
    void createLead_withAssignment_setsAssignedFields() {
        seed();
        LeadRequest request = new LeadRequest("Sunita Rao", "Rao Exports", null, "sunita@rao.com", "walk-in",
                null, "CONTACTED", agent.getId(), "Called once", null, null);

        LeadResponse created = leadService.createLead(request, org.getId(), admin.getId(), true);
        assertThat(created.assignedToId()).isEqualTo(agent.getId());
        assertThat(created.assignedById()).isEqualTo(admin.getId());
        assertThat(created.assignedAt()).isNotNull();
        assertThat(created.stage()).isEqualTo("CONTACTED");
    }

    @Test
    void getAllLeads_agentSeesOnlyOwnLeads_adminSeesAll() {
        seed();
        LeadResponse assignedToAgent = leadService.createLead(
                new LeadRequest("Lead A", null, null, null, null, null, null, agent.getId(), null, null, null),
                org.getId(), admin.getId(), true);
        leadService.createLead(
                new LeadRequest("Lead B", null, null, null, null, null, null, otherAgent.getId(), null, null, null),
                org.getId(), admin.getId(), true);

        List<LeadResponse> agentView = leadService.getAllLeads(org.getId(), agent.getId(), false);
        assertThat(agentView).extracting(LeadResponse::id).containsExactly(assignedToAgent.id());

        List<LeadResponse> adminView = leadService.getAllLeads(org.getId(), admin.getId(), true);
        assertThat(adminView).hasSize(2);
    }

    @Test
    void getLeadById_agentNotAssigned_isDenied() {
        seed();
        LeadResponse lead = leadService.createLead(
                new LeadRequest("Lead C", null, null, null, null, null, null, otherAgent.getId(), null, null, null),
                org.getId(), admin.getId(), true);

        assertThatThrownBy(() -> leadService.getLeadById(lead.id(), org.getId(), agent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void updateLead_changesStageAndNote() {
        seed();
        LeadResponse lead = leadService.createLead(
                new LeadRequest("Lead D", null, null, null, null, null, "NEW", null, "first note", null, null),
                org.getId(), admin.getId(), true);

        LeadResponse updated = leadService.updateLead(lead.id(),
                new LeadRequest("Lead D", null, null, null, null, null, "QUALIFIED", null, "updated note", null,
                        null),
                org.getId(), admin.getId());

        assertThat(updated.stage()).isEqualTo("QUALIFIED");
        assertThat(updated.note()).isEqualTo("updated note");
    }

    @Test
    void softDeleteLead_excludesFromSubsequentQueries() {
        seed();
        LeadResponse lead = leadService.createLead(
                new LeadRequest("Lead E", null, null, null, null, null, null, null, null, null, null),
                org.getId(), admin.getId(), true);

        leadService.softDeleteLead(lead.id(), org.getId(), admin.getId());

        assertThat(leadService.getAllLeads(org.getId(), admin.getId(), true))
                .extracting(LeadResponse::id)
                .doesNotContain(lead.id());
    }

    @Test
    void convertLead_createsCompanyAndDeal_andLinksLead() {
        seed();
        LeadResponse lead = leadService.createLead(
                new LeadRequest("Ravi Kumar", "Kumar Exports", "9876543210", "ravi@kumarexports.in", "Referral",
                        null, "QUALIFIED", agent.getId(), null, null, null),
                org.getId(), admin.getId(), true);

        ConvertLeadResponse result = leadService.convertLead(lead.id(),
                new ConvertLeadRequest(EntityType.PARTNERSHIP_FIRM_LLP), org.getId(), admin.getId());

        CompanyResponse company = companyService.getCompanyById(result.companyId(), org.getId(), null, true);
        assertThat(company.name()).isEqualTo("Kumar Exports");
        assertThat(company.entityType()).isEqualTo(EntityType.PARTNERSHIP_FIRM_LLP);
        assertThat(company.contactEmail()).isEqualTo("ravi@kumarexports.in");
        assertThat(company.contactPhone()).isEqualTo("9876543210");

        DealResponse deal = dealService.getDealById(result.dealId(), org.getId(), admin.getId(), true);
        assertThat(deal.companyId()).isEqualTo(company.id());
        assertThat(deal.referrer()).isEqualTo("Referral");
        assertThat(deal.assignedToId()).isEqualTo(agent.getId());

        assertThat(result.lead().stage()).isEqualTo("CONVERTED");
        assertThat(result.lead().convertedDealId()).isEqualTo(deal.id());
    }

    @Test
    void convertLead_twice_isRejected() {
        seed();
        LeadResponse lead = leadService.createLead(
                new LeadRequest("Lead E", null, null, null, null, null, "QUALIFIED", null, null, null, null),
                org.getId(), admin.getId(), true);
        leadService.convertLead(lead.id(), new ConvertLeadRequest(EntityType.SOLE_PROPRIETORSHIP), org.getId(),
                admin.getId());

        assertThatThrownBy(() -> leadService.convertLead(lead.id(),
                new ConvertLeadRequest(EntityType.SOLE_PROPRIETORSHIP), org.getId(), admin.getId()))
                .isInstanceOf(ConflictException.class);
    }
}
