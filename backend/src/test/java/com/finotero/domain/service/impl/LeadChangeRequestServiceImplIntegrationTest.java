package com.finotero.domain.service.impl;

import com.finotero.domain.dto.lead.LeadChangeRequestCreateRequest;
import com.finotero.domain.dto.lead.LeadChangeRequestResponse;
import com.finotero.domain.dto.lead.LeadRequest;
import com.finotero.domain.dto.lead.LeadResponse;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.LeadChangeRequestService;
import com.finotero.domain.service.LeadService;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class LeadChangeRequestServiceImplIntegrationTest {

    @Autowired
    private LeadService leadService;
    @Autowired
    private LeadChangeRequestService changeRequestService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;

    private Organization org;
    private User admin;
    private User agent;
    private LeadResponse lead;

    private void seed() {
        if (org != null) {
            return;
        }
        org = new Organization();
        org.setName("ChangeRequest Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        admin = newUser(UserRole.ADMIN);
        agent = newUser(UserRole.AGENT);

        lead = leadService.createLead(
                new LeadRequest("Meera Shah", "Shah Textiles", null, null, null, null, "CONTACTED", agent.getId(),
                        "initial note", null, null),
                org.getId(), admin.getId(), true);
    }

    private User newUser(UserRole role) {
        User user = new User();
        user.setOrganization(org);
        user.setName(role + " " + UUID.randomUUID());
        user.setEmail("cr-test-" + UUID.randomUUID() + "@finotero.com");
        user.setPasswordHash("x");
        user.setRole(role);
        user.setMustChangePassword(false);
        return userRepository.save(user);
    }

    @Test
    void createChangeRequest_thenApprove_appliesChangesToLead() {
        seed();
        LeadChangeRequestCreateRequest request = new LeadChangeRequestCreateRequest("INTERESTED",
                "Wants a term loan for expansion", null, "Spoke to him this morning");

        LeadChangeRequestResponse created = changeRequestService.createChangeRequest(lead.id(), request, org.getId(),
                agent.getId(), false);
        assertThat(created.status()).isEqualTo("PENDING");
        assertThat(created.changes().get("stage").from()).isEqualTo("CONTACTED");
        assertThat(created.changes().get("stage").to()).isEqualTo("INTERESTED");

        LeadChangeRequestResponse decided = changeRequestService.decideChangeRequest(created.id(), true,
                org.getId(), admin.getId());
        assertThat(decided.status()).isEqualTo("APPROVED");
        assertThat(decided.decidedById()).isEqualTo(admin.getId());

        LeadResponse updatedLead = leadService.getLeadById(lead.id(), org.getId(), admin.getId(), true);
        assertThat(updatedLead.stage()).isEqualTo("INTERESTED");
        assertThat(updatedLead.note()).isEqualTo("Wants a term loan for expansion");
    }

    @Test
    void createChangeRequest_thenReject_leavesLeadUnchanged() {
        seed();
        LeadChangeRequestCreateRequest request = new LeadChangeRequestCreateRequest("JUNK", null, null,
                "Not interested");

        LeadChangeRequestResponse created = changeRequestService.createChangeRequest(lead.id(), request, org.getId(),
                agent.getId(), false);

        LeadChangeRequestResponse decided = changeRequestService.decideChangeRequest(created.id(), false,
                org.getId(), admin.getId());
        assertThat(decided.status()).isEqualTo("REJECTED");

        LeadResponse unchangedLead = leadService.getLeadById(lead.id(), org.getId(), admin.getId(), true);
        assertThat(unchangedLead.stage()).isEqualTo("CONTACTED");
    }

    @Test
    void decideChangeRequest_alreadyDecided_throws() {
        seed();
        LeadChangeRequestResponse created = changeRequestService.createChangeRequest(lead.id(),
                new LeadChangeRequestCreateRequest("QUALIFIED", null, null, null), org.getId(), agent.getId(), false);
        changeRequestService.decideChangeRequest(created.id(), true, org.getId(), admin.getId());

        assertThatThrownBy(() -> changeRequestService.decideChangeRequest(created.id(), true, org.getId(),
                admin.getId()))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void getPendingChangeRequests_onlyReturnsPending() {
        seed();
        LeadChangeRequestResponse pending = changeRequestService.createChangeRequest(lead.id(),
                new LeadChangeRequestCreateRequest("QUALIFIED", null, null, null), org.getId(), agent.getId(), false);
        LeadChangeRequestResponse decided = changeRequestService.createChangeRequest(lead.id(),
                new LeadChangeRequestCreateRequest("JUNK", null, null, null), org.getId(), agent.getId(), false);
        changeRequestService.decideChangeRequest(decided.id(), false, org.getId(), admin.getId());

        List<LeadChangeRequestResponse> stillPending = changeRequestService.getPendingChangeRequests(org.getId());
        assertThat(stillPending).extracting(LeadChangeRequestResponse::id).containsExactly(pending.id());
    }

    @Test
    void createChangeRequest_byAgentNotAssignedToLead_isDenied() {
        seed();
        User otherAgent = newUser(UserRole.AGENT);

        assertThatThrownBy(() -> changeRequestService.createChangeRequest(lead.id(),
                new LeadChangeRequestCreateRequest("QUALIFIED", null, null, null), org.getId(),
                otherAgent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> changeRequestService.getChangeRequestsForLead(lead.id(), org.getId(),
                otherAgent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
    }
}
