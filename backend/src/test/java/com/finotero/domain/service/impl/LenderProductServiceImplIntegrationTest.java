package com.finotero.domain.service.impl;

import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.lender.LenderResponse;
import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.dto.product.ProductResponse;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.LenderService;
import com.finotero.domain.service.ProductService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Transactional
class LenderProductServiceImplIntegrationTest {

    @Autowired
    private LenderService lenderService;
    @Autowired
    private ProductService productService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;

    private Organization org;
    private User user;

    private UUID orgId() {
        seed();
        return org.getId();
    }

    private UUID userId() {
        seed();
        return user.getId();
    }

    private void seed() {
        if (org != null) {
            return;
        }
        org = new Organization();
        org.setName("Lender/Product Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        user = new User();
        user.setOrganization(org);
        user.setName("Test Admin");
        user.setEmail("lender-test-" + UUID.randomUUID() + "@finotero.com");
        user.setPasswordHash("x");
        user.setRole(UserRole.ADMIN);
        user.setMustChangePassword(false);
        user = userRepository.save(user);
    }

    @Test
    void createAndUpdateLender_persistsAgreementFieldsCorrectly() {
        LenderRequest request = new LenderRequest(
                "Tap Fintech", "Rohan Verma", "rohan@tapfintech.com",
                new BigDecimal("1.250"), "drafted", "Draft agreement text",
                LocalDate.of(2026, 6, 1), 12, null, null, null);

        LenderResponse created = lenderService.createLender(request, orgId(), userId());
        assertThat(created.id()).isNotNull();
        assertThat(created.agrStatus()).isEqualTo("drafted");
        assertThat(created.agrValidityM()).isEqualTo(12);
        assertThat(created.payoutPct()).isEqualByComparingTo("1.250");

        LenderResponse fetched = lenderService.getLenderById(created.id(), orgId());
        assertThat(fetched.name()).isEqualTo("Tap Fintech");
        assertThat(fetched.spoc()).isEqualTo("Rohan Verma");

        LenderRequest signedUpdate = new LenderRequest(
                "Tap Fintech", "Rohan Verma", "rohan@tapfintech.com",
                new BigDecimal("1.250"), "signed", "Signed agreement text",
                LocalDate.of(2026, 6, 5), 12, null, null, null);
        LenderResponse updated = lenderService.updateLender(created.id(), signedUpdate, orgId(), userId());
        assertThat(updated.agrStatus()).isEqualTo("signed");

        assertThat(lenderService.getAllLenders(orgId())).extracting(LenderResponse::id).contains(created.id());
    }

    @Test
    void createLender_minimalFields_defaultsAgrStatusToPending() {
        LenderRequest request = new LenderRequest(
                "HDFC Bank", null, null, null, null, null, null, null, null, null, null);
        LenderResponse created = lenderService.createLender(request, orgId(), userId());
        assertThat(created.agrStatus()).isEqualTo("pending");
    }

    @Test
    void createAndDeactivateProduct_persistsCorrectly() {
        ProductRequest request = new ProductRequest("TL", "Term Loan", true);
        ProductResponse created = productService.createProduct(request, orgId());
        assertThat(created.id()).isNotNull();
        assertThat(created.isActive()).isTrue();

        productService.deactivateProduct(created.id(), orgId());
        ProductResponse fetched = productService.getProductById(created.id(), orgId());
        assertThat(fetched.isActive()).isFalse();
    }
}
