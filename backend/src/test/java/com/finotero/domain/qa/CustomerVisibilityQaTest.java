package com.finotero.domain.qa;

import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.enums.EntityType;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CustomerVisibilityQaTest extends QaTestBase {

    @org.springframework.beans.factory.annotation.Autowired
    private com.finotero.domain.repository.DocChecklistItemRepository checklistItemRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.finotero.domain.repository.CompanyDocumentRepository companyDocumentRepository;

    @Test
    void anAgentSeesOnlyTheirOwnAndClaimableCustomers() throws Exception {
        Tenant t = tenant("Visibility");
        UUID someoneElses = company(t, "Someone Elses Foods");
        dealService.createDeal(dealRequest(someoneElses, t.admin.getId()), t.orgId(), t.admin.getId(), true);
        UUID claimable = company(t, "Claimable Agro");
        dealService.createDeal(dealRequest(claimable, null), t.orgId(), t.admin.getId(), true);
        UUID noDeal = company(t, "No Deal Yet");
        UUID ownNew = companyService.createCompany(
                new CompanyRequest("Agent Added Pvt Ltd", EntityType.PRIVATE_LIMITED_COMPANY, null, null),
                t.orgId(), t.agent.getId()).id();

        mockMvc.perform(get("/api/v1/companies").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].name").value(containsInAnyOrder(
                        "Visibility Textiles", "Claimable Agro", "Agent Added Pvt Ltd")));

        for (UUID hidden : new UUID[] { someoneElses, noDeal }) {
            mockMvc.perform(get("/api/v1/companies/" + hidden).header("Authorization", bearer(t.agent)))
                    .andExpect(status().isNotFound());
            mockMvc.perform(get("/api/v1/companies/" + hidden + "/documents").header("Authorization", bearer(t.agent)))
                    .andExpect(status().isNotFound());
        }
        mockMvc.perform(get("/api/v1/companies/" + ownNew).header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/companies").header("Authorization", bearer(t.admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].name").value(hasItems(
                        "Visibility Textiles", "Someone Elses Foods", "Claimable Agro", "No Deal Yet",
                        "Agent Added Pvt Ltd")));
        mockMvc.perform(get("/api/v1/companies/" + someoneElses).header("Authorization", bearer(t.admin)))
                .andExpect(status().isOk());

        com.finotero.domain.entity.DocChecklistItem item = new com.finotero.domain.entity.DocChecklistItem();
        item.setOrganization(t.org);
        item.setEntityType(EntityType.PRIVATE_LIMITED_COMPANY);
        item.setDocName("GST certificate");
        item = checklistItemRepository.save(item);
        for (UUID c : new UUID[] { t.companyId, someoneElses, claimable, noDeal, ownNew }) {
            companyDocumentRepository.ensureRow(c, item.getId());
        }
        mockMvc.perform(get("/api/v1/company-documents").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].companyId").value(containsInAnyOrder(
                        t.companyId.toString(), claimable.toString(), ownNew.toString())));
        mockMvc.perform(get("/api/v1/company-documents").header("Authorization", bearer(t.admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].companyId").value(containsInAnyOrder(
                        t.companyId.toString(), someoneElses.toString(), claimable.toString(), noDeal.toString(),
                        ownNew.toString())));
    }

    private UUID company(Tenant t, String name) {
        return companyService.createCompany(new CompanyRequest(name, EntityType.PRIVATE_LIMITED_COMPANY, null, null),
                t.orgId(), t.admin.getId()).id();
    }
}
