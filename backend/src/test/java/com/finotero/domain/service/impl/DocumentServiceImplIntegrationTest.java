package com.finotero.domain.service.impl;

import com.finotero.domain.dto.document.CompanyDocumentRequest;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.dto.document.CompanyDocumentResponse;
import com.finotero.domain.dto.document.DocChecklistItemRequest;
import com.finotero.domain.dto.document.DocChecklistItemResponse;
import com.finotero.domain.dto.document.LenderDocumentRequest;
import com.finotero.domain.dto.document.LenderDocumentResponse;
import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.CompanyRepository;
import com.finotero.domain.repository.LenderRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.CompanyDocumentService;
import com.finotero.domain.service.DocChecklistItemService;
import com.finotero.domain.service.LenderDocumentService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class DocumentServiceImplIntegrationTest {

    @Autowired
    private DocChecklistItemService checklistItemService;
    @Autowired
    private CompanyDocumentService companyDocumentService;
    @Autowired
    private LenderDocumentService lenderDocumentService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CompanyRepository companyRepository;
    @Autowired
    private LenderRepository lenderRepository;

    private Organization org;
    private User admin;
    private Company company;
    private Lender lender;

    private void seed() {
        if (org != null) {
            return;
        }
        org = new Organization();
        org.setName("Document Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        admin = new User();
        admin.setOrganization(org);
        admin.setName("Test Admin");
        admin.setEmail("doc-test-" + UUID.randomUUID() + "@finotero.com");
        admin.setPasswordHash("x");
        admin.setRole(UserRole.ADMIN);
        admin.setMustChangePassword(false);
        admin = userRepository.save(admin);

        company = new Company();
        company.setOrganization(org);
        company.setName("Insolare Renewables");
        company.setEntityType(EntityType.PRIVATE_LIMITED_COMPANY);
        company = companyRepository.save(company);

        lender = new Lender();
        lender.setOrganization(org);
        lender.setName("Tata Capital");
        lender = lenderRepository.save(lender);
    }

    @Test
    void createChecklistItem_thenFilterByEntityType() {
        seed();
        checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "PAN Card", 1, true, true, null, null),
                org.getId(), admin.getId());
        checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("SOLE_PROPRIETORSHIP", "KYC", "Shop Act License", 1, true, true, null, null),
                org.getId(), admin.getId());

        List<DocChecklistItemResponse> pvtLtdItems = checklistItemService.getChecklistItems(org.getId(),
                "PRIVATE_LIMITED_COMPANY", null);
        assertThat(pvtLtdItems).extracting(DocChecklistItemResponse::docName).containsExactly("PAN Card");

        assertThat(checklistItemService.getChecklistItems(org.getId(), null, null)).hasSize(2);
    }

    @Test
    void upsertCompanyDocument_agentWithoutADealIsRefused() {
        seed();
        User agent = new User();
        agent.setOrganization(org);
        agent.setName("Test Agent");
        agent.setEmail("doc-agent-" + UUID.randomUUID() + "@finotero.com");
        agent.setPasswordHash("x");
        agent.setRole(UserRole.AGENT);
        agent.setMustChangePassword(false);
        User savedAgent = userRepository.save(agent);
        DocChecklistItemResponse item = checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "GST Certificate", 1,
                        true, true, null, null),
                org.getId(), admin.getId());

        assertThatThrownBy(() -> companyDocumentService.upsertDocument(company.getId(), item.id(),
                new CompanyDocumentRequest("RECEIVED", null, null, null), org.getId(), savedAgent.getId(), false))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void upsertCompanyDocument_createsThenUpdatesSameRow() {
        seed();
        DocChecklistItemResponse item = checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "Certificate of Incorporation", 1,
                        true, true, null, null),
                org.getId(), admin.getId());

        CompanyDocumentResponse created = companyDocumentService.upsertDocument(company.getId(), item.id(),
                new CompanyDocumentRequest("RECEIVED", "UPLOAD", "drive-file-1", "https://drive/1"),
                org.getId(), admin.getId(), true);
        assertThat(created.status()).isEqualTo("RECEIVED");
        assertThat(created.docName()).isEqualTo("Certificate of Incorporation");

        CompanyDocumentResponse updated = companyDocumentService.upsertDocument(company.getId(), item.id(),
                new CompanyDocumentRequest("SENT", "DRIVE", "drive-file-1", "https://drive/1"),
                org.getId(), admin.getId(), true);
        assertThat(updated.id()).isEqualTo(created.id());
        assertThat(updated.status()).isEqualTo("SENT");

        assertThat(companyDocumentService.getDocumentsForCompany(company.getId(), org.getId(), admin.getId(), true)).hasSize(1);
    }

    @Test
    void upsertLenderDocument_defaultsStatusToPendingWhenOmitted() {
        seed();
        DocChecklistItemResponse item = checklistItemService.createChecklistItem(
                new DocChecklistItemRequest(null, "Empanelment", "Signed Agreement", 1, true, true, "LENDER", null),
                org.getId(), admin.getId());

        LenderDocumentResponse created = lenderDocumentService.upsertDocument(lender.getId(), item.id(),
                new LenderDocumentRequest(null, null, null, null), org.getId(), admin.getId());
        assertThat(created.status()).isEqualTo("PENDING");
        assertThat(created.lenderId()).isEqualTo(lender.getId());

        assertThat(lenderDocumentService.getDocumentsForLender(lender.getId(), org.getId())).hasSize(1);
    }

    @Test
    void upsertDocument_rejectsChecklistItemFromTheOtherScope() {
        seed();
        DocChecklistItemResponse customerItem = checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "GST Certificate", 1, true, true, null, null),
                org.getId(), admin.getId());
        DocChecklistItemResponse lenderItem = checklistItemService.createChecklistItem(
                new DocChecklistItemRequest(null, "Empanelment", "Payout Grid", 1, true, true, "LENDER", null),
                org.getId(), admin.getId());
        assertThat(lenderItem.scope()).isEqualTo("LENDER");
        assertThat(lenderItem.entityType()).isNull();
        assertThat(customerItem.phase()).isEqualTo("pre");
        assertThat(lenderItem.phase()).isEqualTo("post");
        DocChecklistItemResponse moved = checklistItemService.updateChecklistItem(customerItem.id(),
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "GST Certificate", 1, true, true, null, "post"),
                org.getId(), admin.getId());
        assertThat(moved.phase()).isEqualTo("post");
        assertThat(checklistItemService.updateChecklistItem(customerItem.id(),
                new DocChecklistItemRequest("PRIVATE_LIMITED_COMPANY", "KYC", "GST Certificate", 2, true, true, null, null),
                org.getId(), admin.getId()).phase()).isEqualTo("post");
        assertThat(checklistItemService.getChecklistItems(org.getId(), null, "LENDER"))
                .extracting(DocChecklistItemResponse::docName).containsExactly("Payout Grid");

        assertThatThrownBy(() -> companyDocumentService.upsertDocument(company.getId(), lenderItem.id(),
                new CompanyDocumentRequest("RECEIVED", null, null, null), org.getId(), admin.getId(), true))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> lenderDocumentService.upsertDocument(lender.getId(), customerItem.id(),
                new LenderDocumentRequest("RECEIVED", null, null, null), org.getId(), admin.getId()))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void createChecklistItem_scopeAndEntityTypeMustAgree() {
        seed();
        assertThatThrownBy(() -> checklistItemService.createChecklistItem(
                new DocChecklistItemRequest(null, "KYC", "No Type", 1, true, true, null, null),
                org.getId(), admin.getId()))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> checklistItemService.createChecklistItem(
                new DocChecklistItemRequest("SOLE_PROPRIETORSHIP", "Empanelment", "Typed Lender Doc", 1, true, true,
                        "LENDER", null),
                org.getId(), admin.getId()))
                .isInstanceOf(BadRequestException.class);
    }
}
