package com.finotero.domain.entity;

import com.finotero.domain.enums.ImportRowStatus;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "import_rows")
public class ImportRow {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "batch_id", nullable = false)
    private ImportBatch batch;

    @Column(name = "sheet_name", nullable = false)
    private String sheetName;

    @Column(name = "row_number", nullable = false)
    private Integer rowNumber;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "raw_json", nullable = false, columnDefinition = "jsonb")
    private String rawJson;

    @Column(name = "company_name_raw")
    private String companyNameRaw;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_company_id")
    private Company matchedCompany;

    @Column(name = "deal_group_key")
    private String dealGroupKey;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_deal_id")
    private Deal matchedDeal;

    @Column(name = "lender_raw")
    private String lenderRaw;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_lender_id")
    private Lender matchedLender;

    @Column(name = "product_raw")
    private String productRaw;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_product_id")
    private Product matchedProduct;

    @Column(name = "status_raw")
    private String statusRaw;

    @Column(name = "mapped_status")
    private String mappedStatus;

    @Column(name = "amount_requested", precision = 18, scale = 2)
    private BigDecimal amountRequested;

    @Column(name = "logged_amount", precision = 18, scale = 2)
    private BigDecimal loggedAmount;

    @Column(name = "sanctioned_amount", precision = 18, scale = 2)
    private BigDecimal sanctionedAmount;

    @Column(name = "login_date")
    private LocalDate loginDate;

    @Column(name = "outcome_date")
    private LocalDate outcomeDate;

    @Column(name = "renewal_date")
    private LocalDate renewalDate;

    @Column(name = "next_action")
    private String nextAction;

    @Column(name = "next_action_date")
    private LocalDate nextActionDate;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "remarks_lender", columnDefinition = "TEXT")
    private String remarksLender;

    @Column(name = "assigned_raw")
    private String assignedRaw;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "matched_assigned_user_id")
    private User matchedAssignedUser;

    @Column(name = "referred_by_raw")
    private String referredByRaw;

    @Column(name = "mandate_status_raw")
    private String mandateStatusRaw;

    @Enumerated(EnumType.STRING)
    @Column(name = "row_status", nullable = false)
    private ImportRowStatus rowStatus = ImportRowStatus.READY;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "issues_json", columnDefinition = "jsonb")
    private String issuesJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "resolution_json", columnDefinition = "jsonb")
    private String resolutionJson;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_deal_id")
    private Deal createdDeal;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_application_id")
    private Application createdApplication;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public ImportBatch getBatch() {
        return batch;
    }

    public void setBatch(ImportBatch batch) {
        this.batch = batch;
    }

    public String getSheetName() {
        return sheetName;
    }

    public void setSheetName(String sheetName) {
        this.sheetName = sheetName;
    }

    public Integer getRowNumber() {
        return rowNumber;
    }

    public void setRowNumber(Integer rowNumber) {
        this.rowNumber = rowNumber;
    }

    public String getRawJson() {
        return rawJson;
    }

    public void setRawJson(String rawJson) {
        this.rawJson = rawJson;
    }

    public String getCompanyNameRaw() {
        return companyNameRaw;
    }

    public void setCompanyNameRaw(String companyNameRaw) {
        this.companyNameRaw = companyNameRaw;
    }

    public Company getMatchedCompany() {
        return matchedCompany;
    }

    public void setMatchedCompany(Company matchedCompany) {
        this.matchedCompany = matchedCompany;
    }

    public String getDealGroupKey() {
        return dealGroupKey;
    }

    public void setDealGroupKey(String dealGroupKey) {
        this.dealGroupKey = dealGroupKey;
    }

    public Deal getMatchedDeal() {
        return matchedDeal;
    }

    public void setMatchedDeal(Deal matchedDeal) {
        this.matchedDeal = matchedDeal;
    }

    public String getLenderRaw() {
        return lenderRaw;
    }

    public void setLenderRaw(String lenderRaw) {
        this.lenderRaw = lenderRaw;
    }

    public Lender getMatchedLender() {
        return matchedLender;
    }

    public void setMatchedLender(Lender matchedLender) {
        this.matchedLender = matchedLender;
    }

    public String getProductRaw() {
        return productRaw;
    }

    public void setProductRaw(String productRaw) {
        this.productRaw = productRaw;
    }

    public Product getMatchedProduct() {
        return matchedProduct;
    }

    public void setMatchedProduct(Product matchedProduct) {
        this.matchedProduct = matchedProduct;
    }

    public String getStatusRaw() {
        return statusRaw;
    }

    public void setStatusRaw(String statusRaw) {
        this.statusRaw = statusRaw;
    }

    public String getMappedStatus() {
        return mappedStatus;
    }

    public void setMappedStatus(String mappedStatus) {
        this.mappedStatus = mappedStatus;
    }

    public BigDecimal getAmountRequested() {
        return amountRequested;
    }

    public void setAmountRequested(BigDecimal amountRequested) {
        this.amountRequested = amountRequested;
    }

    public BigDecimal getLoggedAmount() {
        return loggedAmount;
    }

    public void setLoggedAmount(BigDecimal loggedAmount) {
        this.loggedAmount = loggedAmount;
    }

    public BigDecimal getSanctionedAmount() {
        return sanctionedAmount;
    }

    public void setSanctionedAmount(BigDecimal sanctionedAmount) {
        this.sanctionedAmount = sanctionedAmount;
    }

    public LocalDate getLoginDate() {
        return loginDate;
    }

    public void setLoginDate(LocalDate loginDate) {
        this.loginDate = loginDate;
    }

    public LocalDate getOutcomeDate() {
        return outcomeDate;
    }

    public void setOutcomeDate(LocalDate outcomeDate) {
        this.outcomeDate = outcomeDate;
    }

    public LocalDate getRenewalDate() {
        return renewalDate;
    }

    public void setRenewalDate(LocalDate renewalDate) {
        this.renewalDate = renewalDate;
    }

    public String getNextAction() {
        return nextAction;
    }

    public void setNextAction(String nextAction) {
        this.nextAction = nextAction;
    }

    public LocalDate getNextActionDate() {
        return nextActionDate;
    }

    public void setNextActionDate(LocalDate nextActionDate) {
        this.nextActionDate = nextActionDate;
    }

    public String getRemarks() {
        return remarks;
    }

    public void setRemarks(String remarks) {
        this.remarks = remarks;
    }

    public String getRemarksLender() {
        return remarksLender;
    }

    public void setRemarksLender(String remarksLender) {
        this.remarksLender = remarksLender;
    }

    public String getAssignedRaw() {
        return assignedRaw;
    }

    public void setAssignedRaw(String assignedRaw) {
        this.assignedRaw = assignedRaw;
    }

    public User getMatchedAssignedUser() {
        return matchedAssignedUser;
    }

    public void setMatchedAssignedUser(User matchedAssignedUser) {
        this.matchedAssignedUser = matchedAssignedUser;
    }

    public String getReferredByRaw() {
        return referredByRaw;
    }

    public void setReferredByRaw(String referredByRaw) {
        this.referredByRaw = referredByRaw;
    }

    public String getMandateStatusRaw() {
        return mandateStatusRaw;
    }

    public void setMandateStatusRaw(String mandateStatusRaw) {
        this.mandateStatusRaw = mandateStatusRaw;
    }

    public ImportRowStatus getRowStatus() {
        return rowStatus;
    }

    public void setRowStatus(ImportRowStatus rowStatus) {
        this.rowStatus = rowStatus;
    }

    public String getIssuesJson() {
        return issuesJson;
    }

    public void setIssuesJson(String issuesJson) {
        this.issuesJson = issuesJson;
    }

    public String getResolutionJson() {
        return resolutionJson;
    }

    public void setResolutionJson(String resolutionJson) {
        this.resolutionJson = resolutionJson;
    }

    public Deal getCreatedDeal() {
        return createdDeal;
    }

    public void setCreatedDeal(Deal createdDeal) {
        this.createdDeal = createdDeal;
    }

    public Application getCreatedApplication() {
        return createdApplication;
    }

    public void setCreatedApplication(Application createdApplication) {
        this.createdApplication = createdApplication;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }
}
