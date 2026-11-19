package com.finotero.domain.config;

import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.entity.DocPhase;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.repository.OrganizationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
@Order(2)
public class DefaultDocChecklistSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DefaultDocChecklistSeeder.class);

    private record Category(String name, List<String> docs) {
    }

    private static final Map<EntityType, List<Category>> DEFAULTS = Map.ofEntries(
            Map.entry(EntityType.SOLE_PROPRIETORSHIP, List.of(
                    new Category("Company KYC", List.of(
                            "Self-Declaration form (Must be on Company Letterhead)",
                            "Cancelled cheque — company name, Current A/C, name printed on cheque",
                            "Self-attested GST certificate — 3-page PDF (Not applicable for Non-GST / Agro suppliers)",
                            "Self-attested MSME / Udyam certificate with Annexure")),
                    new Category("Promoter's KYC", List.of(
                            "Self-attested Aadhaar card — front & back",
                            "Self-attested PAN card",
                            "Passport-size colour photograph")),
                    new Category("Additional Docs", List.of(
                            "Latest GSTR-3B (last 12 months)",
                            "Latest 1-year Bank Statement",
                            "Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR + Audit Report (CA attested)")),
                    new Category("For Factoring — Additional Required", List.of(
                            "1 sample Purchase Order (PO)",
                            "1 sample Invoice copy",
                            "Debtor Ledger")))),
            Map.entry(EntityType.PRIVATE_LIMITED_COMPANY, List.of(
                    new Category("Company KYC", List.of(
                            "Self-attested COI (Certificate of Incorporation)",
                            "Self-attested MOA (Memorandum of Association)",
                            "Self-attested AOA (Articles of Association)",
                            "Self-attested Company PAN card",
                            "Cancelled cheque — company name, Current A/C, name printed on cheque",
                            "Self-attested GST certificate (3-page PDF)",
                            "Self-attested MSME / Udyam certificate with Annexure (Applicable if turnover < Rs 500 Cr)")),
                    new Category("Promoter/Director KYC — All Directors", List.of(
                            "Self-attested Aadhaar card (front & back) — all Directors",
                            "Self-attested PAN card — all Directors + stakeholders with 10% or more shareholding",
                            "Latest Shareholding Pattern & List of Directors (On letterhead, CA-certified, not older than 30 days)",
                            "Passport-size colour photographs — all Directors")),
                    new Category("Additional Docs", List.of(
                            "Latest GSTR-3B (last 12 months)",
                            "Latest 1-year Bank Statement",
                            "Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR (CA attested)")),
                    new Category("For Factoring — Additional Required", List.of(
                            "1 sample Purchase Order (PO)",
                            "1 sample Invoice copy",
                            "Debtor Ledger")))),
            Map.entry(EntityType.PARTNERSHIP_FIRM_LLP, List.of(
                    new Category("Company KYC", List.of(
                            "Partnership Deed — notarised, with chain of deed",
                            "Self-attested Company PAN card",
                            "Cancelled cheque — company name, Current A/C, name printed on cheque",
                            "Self-attested GST certificate (3-page PDF) (Not applicable for Non-GST / Agro suppliers)",
                            "Self-attested MSME / Udyam certificate with Annexure",
                            "COI (Certificate of Incorporation) — LLP only, additional requirement")),
                    new Category("Partner KYC — All Partners", List.of(
                            "Self-attested Aadhaar card (front & back) — all Partners",
                            "Self-attested PAN card — all Partners",
                            "Passport-size colour photographs — all Partners")),
                    new Category("Additional Docs", List.of(
                            "Latest GSTR-3B (last 12 months)",
                            "Latest 1-year Bank Statement",
                            "Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR (CA attested)")),
                    new Category("For Factoring — Additional Required", List.of(
                            "1 sample Purchase Order (PO)",
                            "1 sample Invoice copy",
                            "Debtor Ledger")))));

    private static final List<String> LENDER_DEFAULTS = List.of(
            "DSA / Channel Partner Agreement",
            "Payout & Commission Grid",
            "Empanelment Certificate",
            "Firm PAN & GST",
            "Cancelled Cheque — payout account",
            "Product & Policy Note",
            "Login Portal Access Note");

    private final OrganizationRepository organizationRepository;
    private final DocChecklistItemRepository checklistItemRepository;

    public DefaultDocChecklistSeeder(OrganizationRepository organizationRepository,
            DocChecklistItemRepository checklistItemRepository) {
        this.organizationRepository = organizationRepository;
        this.checklistItemRepository = checklistItemRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        for (Organization org : organizationRepository.findAll()) {
            seedIfEmpty(org);
        }
    }

    @Transactional
    public void seedIfEmpty(Organization org) {
        seedCustomerIfEmpty(org);
        seedLenderIfEmpty(org);
    }

    private void seedLenderIfEmpty(Organization org) {
        if (checklistItemRepository.countByOrganizationIdAndScope(org.getId(), ChecklistScope.LENDER) > 0) {
            return;
        }
        List<DocChecklistItem> items = new ArrayList<>();
        int sort = 0;
        for (String doc : LENDER_DEFAULTS) {
            DocChecklistItem item = new DocChecklistItem();
            item.setOrganization(org);
            item.setScope(ChecklistScope.LENDER);
            item.setEntityType(null);
            item.setCategory("Empanelment");
            item.setDocName(doc);
            item.setSortOrder(sort++);
            item.setIsRequired(true);
            item.setIsActive(true);
            items.add(item);
        }
        checklistItemRepository.saveAll(items);
        log.info("Seeded {} default lender checklist items for organization {}", items.size(), org.getId());
    }

    private void seedCustomerIfEmpty(Organization org) {
        if (checklistItemRepository.countByOrganizationIdAndScope(org.getId(), ChecklistScope.CUSTOMER) > 0) {
            return;
        }
        List<DocChecklistItem> items = new ArrayList<>();
        DEFAULTS.forEach((entityType, categories) -> {
            int sort = 0;
            for (Category category : categories) {
                for (String doc : category.docs()) {
                    DocChecklistItem item = new DocChecklistItem();
                    item.setOrganization(org);
                    item.setScope(ChecklistScope.CUSTOMER);
                    item.setEntityType(entityType);
                    item.setCategory(category.name());
                    item.setDocName(doc);
                    item.setPhase(DocPhase.defaultFor(ChecklistScope.CUSTOMER, entityType, doc));
                    item.setSortOrder(sort++);
                    item.setIsRequired(true);
                    item.setIsActive(true);
                    items.add(item);
                }
            }
        });
        checklistItemRepository.saveAll(items);
        log.info("Seeded {} default customer checklist items for organization {}", items.size(), org.getId());
    }
}
