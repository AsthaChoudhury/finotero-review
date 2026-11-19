package com.finotero.domain.service.impl;

import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.dto.application.UpdateApplicationRequestDto;
import com.finotero.domain.dto.communication.CommunicationRequest;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.deal.DealRequest;
import com.finotero.domain.dto.deal.DealResponse;
import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.exception.ConflictException;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class DealOwnershipIntegrationTest {

    @Autowired private DealService dealService;
    @Autowired private CompanyService companyService;
    @Autowired private LenderService lenderService;
    @Autowired private ProductService productService;
    @Autowired private ApplicationService applicationService;
    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private CommunicationService communicationService;

    private UUID orgId;
    private User admin;
    private User riya;
    private User arjun;
    private UUID companyId;

    @BeforeEach
    void seed() {
        Organization org = new Organization();
        org.setName("Ownership Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        orgId = org.getId();
        admin = user(org, UserRole.ADMIN, "Admin");
        riya = user(org, UserRole.AGENT, "Riya");
        arjun = user(org, UserRole.AGENT, "Arjun");
        companyId = companyService.createCompany(
                new CompanyRequest("Acme Textiles", EntityType.PRIVATE_LIMITED_COMPANY, null, null), orgId,
                admin.getId()).id();
    }

    private User user(Organization org, UserRole role, String name) {
        User u = new User();
        u.setOrganization(org);
        u.setName(name);
        u.setEmail(name.toLowerCase() + "-" + UUID.randomUUID() + "@finotero.com");
        u.setPasswordHash("x");
        u.setRole(role);
        u.setMustChangePassword(false);
        return userRepository.save(u);
    }

    private static DealRequest deal(UUID companyId, UUID productId, UUID assignedToId) {
        return new DealRequest(companyId, null, new BigDecimal("5000000"), productId, null, null, null, assignedToId,
                null, null, "off", null, "pending", null, null, null, null, null, null, null, null, null);
    }

    @Test
    void agentsSeeTheirDealsPlusTheUnclaimedPool_andCanClaimOne() {
        DealResponse pool = dealService.createDeal(deal(companyId, null, null), orgId, admin.getId(), true);
        DealResponse arjuns = dealService.createDeal(deal(companyId, null, arjun.getId()), orgId, admin.getId(), true);

        assertThat(dealService.getAllDeals(orgId, riya.getId(), false)).extracting(DealResponse::id)
                .containsExactly(pool.id());

        DealResponse claimed = dealService.claimDeal(pool.id(), orgId, riya.getId(), false);
        assertThat(claimed.assignedToId()).isEqualTo(riya.getId());
        assertThatThrownBy(() -> dealService.claimDeal(arjuns.id(), orgId, riya.getId(), false))
                .isInstanceOf(ConflictException.class);

        dealService.releaseDeal(pool.id(), orgId, riya.getId(), false);
        assertThat(dealService.getAllDeals(orgId, riya.getId(), false).get(0).assignedToId()).isNull();
    }

    @Test
    void anAgentsNewDealIsTheirs_andOnlyAdminsReassign() {
        DealResponse d = dealService.createDeal(deal(companyId, null, arjun.getId()), orgId, riya.getId(), false);
        assertThat(d.assignedToId()).isEqualTo(riya.getId());

        assertThatThrownBy(() -> dealService.updateDeal(d.id(), deal(companyId, null, arjun.getId()), orgId,
                riya.getId(), false)).isInstanceOf(AccessDeniedException.class);
        dealService.updateDeal(d.id(), deal(companyId, null, riya.getId()), orgId, riya.getId(), false);
        assertThat(dealService.updateDeal(d.id(), deal(companyId, null, arjun.getId()), orgId, admin.getId(), true)
                .assignedToId()).isEqualTo(arjun.getId());
    }

    @Test
    void aFilesLenderAndProductCanBeCorrected_butNotIntoADuplicate() {
        UUID tl = productService.createProduct(new ProductRequest("TL", "Term Loan", true), orgId).id();
        UUID cc = productService.createProduct(new ProductRequest("CC", "Cash Credit", true), orgId).id();
        UUID hdfc = lender("HDFC Bank");
        UUID axis = lender("Axis Bank");
        UUID dealId = dealService.createDeal(deal(companyId, tl, null), orgId, admin.getId(), true).id();
        ApplicationResponseDto a = file(dealId, hdfc, tl);
        file(dealId, axis, cc);

        ApplicationResponseDto moved = applicationService.updateApplication(a.id(),
                new UpdateApplicationRequestDto(null, null, null, null, null, null, axis, tl), orgId, admin.getId(),
                true);
        assertThat(moved.lenderId()).isEqualTo(axis);
        assertThat(moved.productId()).isEqualTo(tl);

        assertThatThrownBy(() -> applicationService.updateApplication(a.id(),
                new UpdateApplicationRequestDto(null, null, null, null, null, null, null, cc), orgId, admin.getId(),
                true)).isInstanceOf(IllegalArgumentException.class);
    }

    private UUID lender(String name) {
        return lenderService.createLender(
                new LenderRequest(name, null, null, null, null, null, null, null, null, null, null), orgId,
                admin.getId()).id();
    }

    private ApplicationResponseDto file(UUID dealId, UUID lenderId, UUID productId) {
        return applicationService.createApplication(new CreateApplicationRequestDto(dealId, lenderId, productId,
                new BigDecimal("1000000"), null, null, null), orgId, admin.getId(), true);
    }

    private static CommunicationRequest msg(String kind, UUID dealId) {
        return new CommunicationRequest("email", kind, null, dealId, null, null, "ceo@acme.example", "Subject", "Body");
    }

    @Test
    void loggingAMessageRecordsItAndMovesTheDealOn() {
        DealResponse d = dealService.createDeal(deal(companyId, null, riya.getId()), orgId, admin.getId(), true);

        communicationService.log(msg("status", d.id()), orgId, riya.getId(), false);
        communicationService.log(msg("mandate", d.id()), orgId, riya.getId(), false);
        communicationService.log(msg("mandate_forward", d.id()), orgId, riya.getId(), false);

        DealResponse after = dealService.getDealById(d.id(), orgId, admin.getId(), true);
        assertThat(after.lastStatusAt()).isNotNull();
        assertThat(after.mandateStatus()).isEqualTo("sent");
        assertThat(after.mandateSentAt()).isNotNull();
        assertThat(after.mandateFwdAt()).isNotNull();

        assertThat(communicationService.forCompany(companyId, orgId, riya.getId(), false)).hasSize(3);
        assertThat(communicationService.forCompany(companyId, orgId, admin.getId(), true)).hasSize(3);
        assertThat(communicationService.forCompany(companyId, orgId, arjun.getId(), false)).isEmpty();

        assertThatThrownBy(() -> communicationService.log(msg("status", d.id()), orgId, arjun.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
    }
}
