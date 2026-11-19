package com.finotero.domain.qa;

import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.dto.deal.DealRequest;
import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.product.ProductRequest;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.security.JwtUtils;
import com.finotero.domain.security.UserPrincipal;
import com.finotero.domain.service.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.UUID;

abstract class QaTestBase {

    @Autowired protected MockMvc mockMvc;
    @Autowired protected JwtUtils jwtUtils;
    @Autowired protected PasswordEncoder passwordEncoder;
    @Autowired protected OrganizationRepository organizationRepository;
    @Autowired protected UserRepository userRepository;
    @Autowired protected com.finotero.domain.repository.UserSessionRepository userSessionRepository;
    @Autowired protected CompanyService companyService;
    @Autowired protected DealService dealService;
    @Autowired protected LenderService lenderService;
    @Autowired protected ProductService productService;
    @Autowired protected ApplicationService applicationService;

    protected class Tenant {
        Organization org;
        User admin;
        User agent;
        UUID companyId;
        UUID dealId;
        UUID lenderId;
        UUID productId;
        UUID applicationId;

        UUID orgId() {
            return org.getId();
        }
    }

    protected Tenant tenant(String label) {
        Tenant t = new Tenant();
        Organization org = new Organization();
        org.setName("QA " + label + " " + UUID.randomUUID());
        t.org = organizationRepository.save(org);
        t.admin = user(t.org, UserRole.ADMIN, label + "-admin", "admin-password");
        t.agent = user(t.org, UserRole.AGENT, label + "-agent", "agent-password");
        t.companyId = companyService.createCompany(
                new CompanyRequest(label + " Textiles", EntityType.PRIVATE_LIMITED_COMPANY, null, null),
                t.orgId(), t.admin.getId()).id();
        t.productId = productService.createProduct(
                new ProductRequest("TL" + UUID.randomUUID().toString().substring(0, 4), "Term Loan", true),
                t.orgId()).id();
        t.lenderId = lenderService.createLender(lenderRequest(label + " Bank"), t.orgId(), t.admin.getId()).id();
        t.dealId = dealService.createDeal(dealRequest(t.companyId, t.agent.getId()), t.orgId(), t.admin.getId(),
                true).id();
        t.applicationId = applicationService.createApplication(
                new CreateApplicationRequestDto(t.dealId, t.lenderId, t.productId, new BigDecimal("100"), null, null,
                        null),
                t.orgId(), t.admin.getId(), true).id();
        return t;
    }

    protected User user(Organization org, UserRole role, String name, String password) {
        User u = new User();
        u.setOrganization(org);
        u.setName(name);
        u.setEmail(name.toLowerCase() + "-" + UUID.randomUUID() + "@finotero.com");
        u.setPasswordHash(passwordEncoder.encode(password));
        u.setRole(role);
        u.setMustChangePassword(false);
        return userRepository.save(u);
    }

    protected String bearer(User u) {
        return "Bearer " + jwtUtils.generateJwtToken(UserPrincipal.create(u), liveSession(u));
    }

    protected UUID liveSession(User u) {
        com.finotero.domain.entity.UserSession s = new com.finotero.domain.entity.UserSession();
        s.setUser(u);
        s.setRefreshTokenHash(jwtUtils.hashToken(UUID.randomUUID().toString()));
        s.setExpiresAt(java.time.OffsetDateTime.now().plusDays(1));
        return userSessionRepository.save(s).getId();
    }

    protected static LenderRequest lenderRequest(String name) {
        return new LenderRequest(name, null, null, null, null, null, null, null, null, null, null);
    }

    protected static DealRequest dealRequest(UUID companyId, UUID assignedToId) {
        return new DealRequest(companyId, null, new BigDecimal("5000000"), null, null, null, null, assignedToId,
                null, null, "off", null, "pending", null, null, null, null, null, null, null, null, null);
    }
}
