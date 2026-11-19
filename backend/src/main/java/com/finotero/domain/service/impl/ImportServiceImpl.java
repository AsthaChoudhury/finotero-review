package com.finotero.domain.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finotero.domain.dto.importing.*;
import com.finotero.domain.entity.*;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.enums.ImportBatchStatus;
import com.finotero.domain.enums.ImportRowStatus;
import com.finotero.domain.enums.LeadStage;
import com.finotero.domain.exception.ConflictException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.ImportService;
import com.finotero.domain.service.importing.ExcelWorkbookParser;
import com.finotero.domain.service.importing.ParsedRow;
import com.finotero.domain.service.importing.RowResolver;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class ImportServiceImpl implements ImportService {

    private static final List<String> SHEET_NAMES = List.of("Aug26");
    private static final ApplicationStatus DEFAULT_STATUS = ApplicationStatus.MEETING;
    private static final EntityType DEFAULT_ENTITY_TYPE = EntityType.PRIVATE_LIMITED_COMPANY;

    private final ImportBatchRepository importBatchRepository;
    private final ImportRowRepository importRowRepository;
    private final CompanyRepository companyRepository;
    private final DealRepository dealRepository;
    private final ApplicationRepository applicationRepository;
    private final LenderRepository lenderRepository;
    private final LenderAliasRepository lenderAliasRepository;
    private final LeadRepository leadRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public ImportServiceImpl(ImportBatchRepository importBatchRepository,
            ImportRowRepository importRowRepository,
            CompanyRepository companyRepository,
            DealRepository dealRepository,
            ApplicationRepository applicationRepository,
            LenderRepository lenderRepository,
            LenderAliasRepository lenderAliasRepository, LeadRepository leadRepository,
            ProductRepository productRepository,
            UserRepository userRepository,
            OrganizationRepository organizationRepository,
            ObjectMapper objectMapper, Clock clock) {
        this.importBatchRepository = importBatchRepository;
        this.importRowRepository = importRowRepository;
        this.companyRepository = companyRepository;
        this.dealRepository = dealRepository;
        this.applicationRepository = applicationRepository;
        this.lenderRepository = lenderRepository;
        this.lenderAliasRepository = lenderAliasRepository;
        this.leadRepository = leadRepository;
        this.productRepository = productRepository;
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    @Transactional
    public ImportBatchResponse preview(UUID orgId, UUID userId, String filename, InputStream fileStream)
            throws IOException {
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId).orElse(null);

        RowResolver.Context ctx = loadContext(orgId);
        List<ExcelWorkbookParser.SheetResult> sheetResults = new ExcelWorkbookParser().parse(fileStream, SHEET_NAMES);

        ImportBatch batch = new ImportBatch();
        batch.setOrganization(org);
        batch.setSourceFilename(filename);
        batch.setCreatedBy(currentUser);
        batch = importBatchRepository.save(batch);

        int ready = 0;
        int review = 0;
        int error = 0;
        int total = 0;
        for (ExcelWorkbookParser.SheetResult sheetResult : sheetResults) {
            if (!sheetResult.found()) {
                continue;
            }
            for (ParsedRow parsed : sheetResult.rows()) {
                RowResolver.Result resolved = RowResolver.resolve(parsed, ctx);
                ImportRow row = buildImportRow(batch, parsed, resolved);
                importRowRepository.save(row);
                total++;
                switch (resolved.rowStatus()) {
                    case READY -> ready++;
                    case NEEDS_REVIEW -> review++;
                    case ERROR -> error++;
                }
            }
        }

        batch.setTotalRows(total);
        batch.setReadyRows(ready);
        batch.setReviewRows(review);
        batch.setErrorRows(error);
        batch = importBatchRepository.save(batch);
        return toBatchResponse(batch);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ImportBatchResponse> listBatches(UUID orgId) {
        return importBatchRepository.findAllByOrganizationId(orgId).stream().map(this::toBatchResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ImportBatchResponse getBatch(UUID batchId, UUID orgId) {
        return toBatchResponse(getBatchOrThrow(batchId, orgId));
    }

    @Override
    @Transactional(readOnly = true)
    public List<ImportRowResponse> listRows(UUID batchId, UUID orgId, ImportRowStatus statusFilter) {
        getBatchOrThrow(batchId, orgId);
        List<ImportRow> rows = statusFilter != null
                ? importRowRepository.findAllByBatchIdAndRowStatusOrderBySheetNameAscRowNumberAsc(batchId,
                        statusFilter)
                : importRowRepository.findAllByBatchIdOrderBySheetNameAscRowNumberAsc(batchId);
        return rows.stream().map(this::toRowResponse).toList();
    }

    @Override
    @Transactional
    public ImportRowResponse resolveRow(UUID batchId, UUID rowId, UUID orgId, ImportRowResolutionRequest request) {
        getBatchOrThrow(batchId, orgId);
        ImportRow row = importRowRepository.findByIdAndBatchId(rowId, batchId)
                .orElseThrow(() -> new ResourceNotFoundException("ImportRow", "id", rowId));

        row.setResolutionJson(toJson(request));
        if (hasAnyOverride(request)) {
            row.setRowStatus(ImportRowStatus.READY);
        }
        row = importRowRepository.save(row);
        return toRowResponse(row);
    }

    @Override
    @Transactional
    public ImportCommitResponse commit(UUID batchId, UUID orgId, UUID userId) {
        ImportBatch batch = getBatchOrThrow(batchId, orgId);
        if (importBatchRepository.moveStatus(batchId, orgId, ImportBatchStatus.PENDING_REVIEW,
                ImportBatchStatus.COMMITTED) == 0) {
            throw new ConflictException("This import has already been committed or discarded");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        List<ImportRow> rows = importRowRepository.findAllByBatchIdOrderBySheetNameAscRowNumberAsc(batchId);

        Map<String, Company> companiesByName = new HashMap<>();
        for (Company c : companyRepository.findAllByOrganizationId(orgId)) {
            companiesByName.put(RowResolver.normalize(c.getName()), c);
        }
        Map<String, Lender> lendersByName = new HashMap<>();
        List<Lender> knownLenders = new ArrayList<>();
        for (Lender l : lenderRepository.findAllByOrganizationId(orgId)) {
            lendersByName.put(RowResolver.normalize(l.getName()), l);
            knownLenders.add(l);
        }
        Set<String> existingAliasTexts = new HashSet<>();
        for (LenderAlias a : lenderAliasRepository.findAllByOrganizationId(orgId)) {
            existingAliasTexts.add(RowResolver.normalize(a.getAlias()));
        }
        Map<String, Product> productsByKey = new HashMap<>();
        for (Product p : productRepository.findAllByOrganizationId(orgId)) {
            productsByKey.put(RowResolver.normalize(p.getName()), p);
            productsByKey.put(RowResolver.normalize(p.getCode()), p);
        }
        Map<String, Deal> dealsByKey = new HashMap<>();
        Map<UUID, List<Deal>> existingDealsByCompany = new HashMap<>();

        int companiesCreated = 0;
        int dealsCreated = 0;
        int applicationsCreated = 0;
        int lendersCreated = 0;
        int productsCreated = 0;
        Map<UUID, Deal> leadDealByCompany = new LinkedHashMap<>();
        Map<UUID, Product> leadProductByCompany = new HashMap<>();
        List<ImportCommitResponse.SkippedRow> skipped = new ArrayList<>();

        for (ImportRow row : rows) {
            ImportRowResolutionRequest resolution = parseResolution(row.getResolutionJson());
            boolean explicitSkip = resolution != null && Boolean.TRUE.equals(resolution.skip());

            if (explicitSkip) {
                skipped.add(skippedRow(row, "Manually skipped"));
                continue;
            }
            boolean companyFixedManually = resolution != null && resolution.companyId() != null;
            if (row.getRowStatus() == ImportRowStatus.ERROR && !companyFixedManually) {
                skipped.add(skippedRow(row, "Unresolved: " + summarizeIssues(row.getIssuesJson())));
                continue;
            }

            Company company;
            if (companyFixedManually) {
                company = companyRepository.findByIdAndOrganizationId(resolution.companyId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Company", "id", resolution.companyId()));
            } else if (row.getMatchedCompany() != null) {
                company = row.getMatchedCompany();
            } else {
                String key = RowResolver.normalize(row.getCompanyNameRaw());
                company = companiesByName.get(key);
                if (company == null) {
                    company = new Company();
                    company.setOrganization(org);
                    company.setName(row.getCompanyNameRaw().trim());
                    company.setEntityType(DEFAULT_ENTITY_TYPE);
                    company.setCreatedBy(currentUser);
                    company.setUpdatedBy(currentUser);
                    company = companyRepository.save(company);
                    companiesByName.put(key, company);
                    companiesCreated++;
                }
            }

            String dealKey = company.getId() + "|" + row.getDealGroupKey();
            Deal deal = dealsByKey.get(dealKey);
            if (deal == null) {
                List<Deal> existingForCompany = existingDealsByCompany.computeIfAbsent(company.getId(),
                        id -> dealRepository.findAllByCompanyIdAndOrganizationId(id, orgId));
                deal = existingForCompany.stream()
                        .filter(d -> amountsMatch(d.getAmountRequested(), row.getAmountRequested()))
                        .findFirst().orElse(null);
            }
            if (deal == null) {
                deal = new Deal();
                deal.setOrganization(org);
                deal.setCompany(company);
                deal.setAmountRequested(row.getAmountRequested());
                deal.setReferrer(row.getReferredByRaw());
                deal.setRenewalDate(row.getRenewalDate());
                deal.setRemarks(row.getRemarks());
                String mandateStatus = mandateStatus(row.getMandateStatusRaw());
                if (mandateStatus != null) {
                    deal.setMandateStatus(mandateStatus);
                }
                deal.setCreatedBy(currentUser);
                deal.setUpdatedBy(currentUser);

                User assignedTo = resolution != null && resolution.assignedUserId() != null
                        ? userRepository.findByIdAndOrganizationId(resolution.assignedUserId(), orgId)
                                .orElseThrow(() -> new ResourceNotFoundException("User", "id",
                                        resolution.assignedUserId()))
                        : row.getMatchedAssignedUser();
                if (assignedTo != null) {
                    deal.setAssignedTo(assignedTo);
                    deal.setAssignedBy(currentUser);
                    deal.setAssignedAt(OffsetDateTime.now());
                }

                deal = dealRepository.save(deal);
                dealsCreated++;
                dealsByKey.put(dealKey, deal);
            } else if (dealsByKey.containsKey(dealKey)) {
                String extra = row.getRemarks();
                String current = deal.getRemarks();
                if (extra != null && !extra.isBlank() && (current == null || !current.contains(extra.trim()))) {
                    deal.setRemarks(current == null || current.isBlank() ? extra.trim() : current + "\n" + extra.trim());
                    deal = dealRepository.save(deal);
                    dealsByKey.put(dealKey, deal);
                }
            }

            Lender lender;
            if (resolution != null && resolution.lenderId() != null) {
                lender = lenderRepository.findByIdAndOrganizationId(resolution.lenderId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", resolution.lenderId()));
            } else if (row.getMatchedLender() != null) {
                lender = row.getMatchedLender();
            } else if (row.getLenderRaw() != null && !row.getLenderRaw().isBlank()
                    && !RowResolver.BLANK_LENDER_TOKENS.contains(RowResolver.normalize(row.getLenderRaw()))) {
                String key = RowResolver.normalize(row.getLenderRaw());
                lender = lendersByName.get(key);
                if (lender == null) {
                    List<Lender> loose = RowResolver.looseMatches(row.getLenderRaw(), knownLenders);
                    lender = loose.size() == 1 ? loose.get(0) : null;
                }
                if (lender == null) {
                    lender = new Lender();
                    lender.setOrganization(org);
                    lender.setName(row.getLenderRaw().trim());
                    lender.setCreatedBy(currentUser);
                    lender.setUpdatedBy(currentUser);
                    lender = lenderRepository.save(lender);
                    lendersByName.put(key, lender);
                    knownLenders.add(lender);
                    lendersCreated++;
                }
            } else {
                lender = null;
            }
            if (lender != null) {
                String aliasKey = RowResolver.normalize(row.getLenderRaw());
                if (!aliasKey.isEmpty() && !existingAliasTexts.contains(aliasKey)) {
                    LenderAlias alias = new LenderAlias();
                    alias.setOrganization(org);
                    alias.setLender(lender);
                    alias.setAlias(row.getLenderRaw().trim());
                    alias.setCreatedBy(currentUser);
                    lenderAliasRepository.save(alias);
                    existingAliasTexts.add(aliasKey);
                }
            }

            Product product;
            if (resolution != null && resolution.productId() != null) {
                product = productRepository.findByIdAndOrganizationId(resolution.productId(), orgId)
                        .orElseThrow(() -> new ResourceNotFoundException("Product", "id", resolution.productId()));
            } else if (row.getMatchedProduct() != null) {
                product = row.getMatchedProduct();
            } else if (row.getProductRaw() != null && !row.getProductRaw().isBlank()) {
                String key = RowResolver.normalize(row.getProductRaw());
                product = productsByKey.get(key);
                if (product == null) {
                    product = new Product();
                    product.setOrganization(org);
                    product.setCode(row.getProductRaw().trim());
                    product.setName(row.getProductRaw().trim());
                    product = productRepository.save(product);
                    productsByKey.put(key, product);
                    productsCreated++;
                }
            } else {
                product = null;
            }

            String statusName = resolution != null && resolution.mappedStatus() != null
                    ? resolution.mappedStatus()
                    : row.getMappedStatus();
            ApplicationStatus status = statusName != null ? ApplicationStatus.valueOf(statusName) : DEFAULT_STATUS;

            boolean settled = status == ApplicationStatus.REJECTED || status == ApplicationStatus.CUSTREJ
                    || status == ApplicationStatus.DISBURSED;
            if (lender != null && product != null && !settled
                    && applicationRepository.existsActiveApplication(deal.getId(), lender.getId(), product.getId(),
                            orgId)) {
                skipped.add(skippedRow(row, "Duplicate: this deal already has a live file with "
                        + lender.getName() + " for " + product.getName()));
                continue;
            }

            Application app = new Application();
            app.setOrganizationId(orgId);
            app.setDeal(deal);
            app.setLender(lender);
            app.setProduct(product);
            app.setStatus(status);
            app.setLoginDate(row.getLoginDate());
            app.setLoggedAmount(row.getLoggedAmount());
            app.setSanctionedAmount(row.getSanctionedAmount());
            app.setOutcomeDate(row.getOutcomeDate());
            app.setLenderRemarks(row.getRemarksLender());
            app.setNextAction(row.getNextAction());
            app.setNextActionDate(row.getNextActionDate());
            LocalDate movedOn = row.getOutcomeDate() != null ? row.getOutcomeDate() : row.getLoginDate();
            if (movedOn != null) {
                app.setStageAt(movedOn.atStartOfDay(clock.getZone()).toOffsetDateTime());
            }
            app.setCreatedBy(userId);
            app.setUpdatedBy(userId);
            app = applicationRepository.save(app);
            applicationsCreated++;

            row.setCreatedDeal(deal);
            row.setCreatedApplication(app);
            importRowRepository.save(row);

            leadDealByCompany.putIfAbsent(company.getId(), deal);
            if (product != null) {
                leadProductByCompany.putIfAbsent(company.getId(), product);
            }
        }

        int leadsCreated = createConvertedLeads(org, currentUser, leadDealByCompany, leadProductByCompany);

        batch.setStatus(ImportBatchStatus.COMMITTED);
        batch.setCommittedAt(OffsetDateTime.now());
        batch.setCreatedRows(applicationsCreated);
        batch.setSkippedRows(skipped.size());
        importBatchRepository.save(batch);

        return new ImportCommitResponse(batchId, companiesCreated, dealsCreated, applicationsCreated, lendersCreated,
                productsCreated, leadsCreated, skipped.size(), skipped);
    }

    @Override
    @Transactional
    public void discard(UUID batchId, UUID orgId) {
        getBatchOrThrow(batchId, orgId);
        if (importBatchRepository.moveStatus(batchId, orgId, ImportBatchStatus.PENDING_REVIEW,
                ImportBatchStatus.DISCARDED) == 0) {
            throw new ConflictException("This import has already been committed or discarded");
        }
    }

    private RowResolver.Context loadContext(UUID orgId) {
        return new RowResolver.Context(
                companyRepository.findAllByOrganizationId(orgId),
                lenderRepository.findAllByOrganizationId(orgId),
                lenderAliasRepository.findAllByOrganizationId(orgId),
                productRepository.findAllByOrganizationId(orgId),
                userRepository.findAllByOrganizationId(orgId));
    }

    private ImportBatch getBatchOrThrow(UUID batchId, UUID orgId) {
        return importBatchRepository.findByIdAndOrganizationId(batchId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("ImportBatch", "id", batchId));
    }

    private ImportRow buildImportRow(ImportBatch batch, ParsedRow parsed, RowResolver.Result resolved) {
        ImportRow row = new ImportRow();
        row.setBatch(batch);
        row.setSheetName(parsed.sheetName);
        row.setRowNumber(parsed.rowNumber);
        row.setRawJson(toJson(parsed.rawByHeader));

        row.setCompanyNameRaw(parsed.companyNameRaw);
        row.setMatchedCompany(resolved.matchedCompany());
        row.setDealGroupKey(resolved.dealGroupKey());

        row.setLenderRaw(parsed.lenderRaw);
        row.setMatchedLender(resolved.matchedLender());

        row.setProductRaw(parsed.productRaw);
        row.setMatchedProduct(resolved.matchedProduct());

        row.setStatusRaw(parsed.statusRaw);
        row.setMappedStatus(resolved.mappedStatus() != null ? resolved.mappedStatus().name() : null);

        row.setAmountRequested(parsed.amountRequested);
        row.setLoggedAmount(parsed.loggedAmount);
        row.setSanctionedAmount(parsed.sanctionedAmount);
        row.setLoginDate(parsed.loginDate);
        row.setOutcomeDate(parsed.decisionDate);
        row.setRenewalDate(parsed.renewalDate);
        row.setNextAction(parsed.nextAction);
        row.setNextActionDate(parsed.nextActionDate);
        row.setRemarks(parsed.remarks);
        row.setRemarksLender(parsed.remarksLender);
        row.setAssignedRaw(parsed.assignedRaw);
        row.setMatchedAssignedUser(resolved.matchedAssignedUser());
        row.setReferredByRaw(parsed.referredByRaw);
        row.setMandateStatusRaw(parsed.mandateStatusRaw);

        row.setRowStatus(resolved.rowStatus());
        row.setIssuesJson(toJson(resolved.issues()));
        return row;
    }

    private ImportBatchResponse toBatchResponse(ImportBatch b) {
        return new ImportBatchResponse(b.getId(), b.getSourceFilename(), b.getStatus(), b.getTotalRows(),
                b.getReadyRows(), b.getReviewRows(), b.getErrorRows(), b.getCreatedRows(), b.getSkippedRows(),
                b.getCreatedAt(), b.getCommittedAt());
    }

    private ImportRowResponse toRowResponse(ImportRow r) {
        return new ImportRowResponse(
                r.getId(), r.getSheetName(), r.getRowNumber(),
                r.getCompanyNameRaw(), r.getMatchedCompany() != null ? r.getMatchedCompany().getId() : null,
                r.getMatchedCompany() != null ? r.getMatchedCompany().getName() : null,
                r.getDealGroupKey(), r.getMatchedDeal() != null ? r.getMatchedDeal().getId() : null,
                r.getLenderRaw(), r.getMatchedLender() != null ? r.getMatchedLender().getId() : null,
                r.getMatchedLender() != null ? r.getMatchedLender().getName() : null,
                r.getProductRaw(), r.getMatchedProduct() != null ? r.getMatchedProduct().getId() : null,
                r.getMatchedProduct() != null ? r.getMatchedProduct().getName() : null,
                r.getStatusRaw(), r.getMappedStatus(),
                r.getAmountRequested(), r.getLoggedAmount(), r.getSanctionedAmount(),
                r.getLoginDate(), r.getOutcomeDate(), r.getNextAction(), r.getNextActionDate(), r.getRemarks(),
                r.getAssignedRaw(),
                r.getMatchedAssignedUser() != null ? r.getMatchedAssignedUser().getId() : null,
                r.getMatchedAssignedUser() != null ? r.getMatchedAssignedUser().getName() : null,
                r.getRowStatus(), parseIssues(r.getIssuesJson()), parseResolution(r.getResolutionJson()));
    }

    private ImportCommitResponse.SkippedRow skippedRow(ImportRow row, String reason) {
        return new ImportCommitResponse.SkippedRow(row.getId(), row.getRowNumber(), row.getSheetName(), reason);
    }

    private int createConvertedLeads(Organization org, User currentUser, Map<UUID, Deal> dealByCompany,
            Map<UUID, Product> productByCompany) {
        Set<UUID> companiesWithLead = new HashSet<>();
        Set<String> leadCompanyNames = new HashSet<>();
        for (Lead lead : leadRepository.findAllByOrganizationId(org.getId())) {
            if (lead.getConvertedDeal() != null) {
                companiesWithLead.add(lead.getConvertedDeal().getCompany().getId());
            }
            leadCompanyNames.add(RowResolver.normalize(lead.getCompanyName()));
        }

        int created = 0;
        for (Map.Entry<UUID, Deal> entry : dealByCompany.entrySet()) {
            Deal deal = entry.getValue();
            Company company = deal.getCompany();
            if (companiesWithLead.contains(entry.getKey())
                    || leadCompanyNames.contains(RowResolver.normalize(company.getName()))) {
                continue;
            }
            Lead lead = new Lead();
            lead.setOrganization(org);
            lead.setName(company.getName());
            lead.setCompanyName(company.getName());
            lead.setSource(deal.getReferrer());
            lead.setProduct(productByCompany.get(entry.getKey()));
            lead.setStage(LeadStage.CONVERTED);
            lead.setNote(deal.getRemarks());
            lead.setConvertedDeal(deal);
            if (deal.getAssignedTo() != null) {
                lead.setAssignedTo(deal.getAssignedTo());
                lead.setAssignedBy(currentUser);
                lead.setAssignedAt(OffsetDateTime.now());
            }
            lead.setCreatedBy(currentUser);
            lead.setUpdatedBy(currentUser);
            leadRepository.save(lead);
            created++;
        }
        return created;
    }

    private static String mandateStatus(String raw) {
        String value = RowResolver.normalize(raw);
        if (value.equals("yes") || value.equals("signed")) {
            return "signed";
        }
        if (value.equals("no")) {
            return "pending";
        }
        return null;
    }

    private boolean amountsMatch(BigDecimal a, BigDecimal b) {
        if (a == null || b == null) {
            return a == b;
        }
        return a.compareTo(b) == 0;
    }

    private boolean hasAnyOverride(ImportRowResolutionRequest r) {
        return r != null && (r.companyId() != null || r.lenderId() != null || r.productId() != null
                || r.assignedUserId() != null || r.mappedStatus() != null || Boolean.TRUE.equals(r.skip()));
    }

    private String summarizeIssues(String issuesJson) {
        List<ImportIssue> issues = parseIssues(issuesJson);
        return issues.isEmpty() ? "no details" : issues.get(0).message();
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize import data", e);
        }
    }

    private List<ImportIssue> parseIssues(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<ImportIssue>>() {
            });
        } catch (IOException e) {
            return List.of();
        }
    }

    private ImportRowResolutionRequest parseResolution(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, ImportRowResolutionRequest.class);
        } catch (IOException e) {
            return null;
        }
    }
}
