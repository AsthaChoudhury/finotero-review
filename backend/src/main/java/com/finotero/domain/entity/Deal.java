package com.finotero.domain.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "deals")
public class Deal {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    private Company company;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "existing_lender_id")
    private Lender existingLender;

    @Column(name = "amount_requested", precision = 18, scale = 2)
    private BigDecimal amountRequested;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    private Product product;

    private String referrer;

    @Column(name = "renewal_date")
    private LocalDate renewalDate;

    private String remarks;

    @Column(name = "drive_folder_id")
    private String driveFolderId;

    @Column(name = "drive_folder_url")
    private String driveFolderUrl;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_to")
    private User assignedTo;

    @Column(name = "assigned_at")
    private OffsetDateTime assignedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_by")
    private User assignedBy;

    @Column(name = "mandate_date")
    private LocalDate mandateDate;

    @Column(name = "renewal_status")
    private String renewalStatus;

    @Column(name = "cadence", nullable = false)
    private String cadence = "off";

    @Column(name = "last_status_at")
    private OffsetDateTime lastStatusAt;

    @Column(name = "mandate_status", nullable = false)
    private String mandateStatus = "pending";

    @Column(name = "mandate_fee_pct", precision = 6, scale = 3)
    private BigDecimal mandateFeePct;

    @Column(name = "mandate_validity_months")
    private Integer mandateValidityMonths;

    @Column(name = "mandate_min_fee", precision = 18, scale = 2)
    private BigDecimal mandateMinFee;

    @Column(name = "mandate_trigger")
    private String mandateTrigger;

    @Column(name = "mandate_exclusive")
    private String mandateExclusive;

    @Column(name = "mandate_text", columnDefinition = "TEXT")
    private String mandateText;

    @Column(name = "mandate_approved_at")
    private OffsetDateTime mandateApprovedAt;

    @Column(name = "mandate_sent_at")
    private OffsetDateTime mandateSentAt;

    @Column(name = "mandate_fwd_at")
    private OffsetDateTime mandateFwdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by")
    private User updatedBy;

    @Column(name = "deleted_at")
    private OffsetDateTime deletedAt;

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public Organization getOrganization() {
        return organization;
    }

    public void setOrganization(Organization organization) {
        this.organization = organization;
    }

    public Company getCompany() {
        return company;
    }

    public void setCompany(Company company) {
        this.company = company;
    }

    public Lender getExistingLender() {
        return existingLender;
    }

    public void setExistingLender(Lender existingLender) {
        this.existingLender = existingLender;
    }

    public BigDecimal getAmountRequested() {
        return amountRequested;
    }

    public void setAmountRequested(BigDecimal amountRequested) {
        this.amountRequested = amountRequested;
    }

    public Product getProduct() {
        return product;
    }

    public void setProduct(Product product) {
        this.product = product;
    }

    public String getReferrer() {
        return referrer;
    }

    public void setReferrer(String referrer) {
        this.referrer = referrer;
    }

    public LocalDate getRenewalDate() {
        return renewalDate;
    }

    public void setRenewalDate(LocalDate renewalDate) {
        this.renewalDate = renewalDate;
    }

    public String getRemarks() {
        return remarks;
    }

    public void setRemarks(String remarks) {
        this.remarks = remarks;
    }

    public String getDriveFolderId() {
        return driveFolderId;
    }

    public void setDriveFolderId(String driveFolderId) {
        this.driveFolderId = driveFolderId;
    }

    public String getDriveFolderUrl() {
        return driveFolderUrl;
    }

    public void setDriveFolderUrl(String driveFolderUrl) {
        this.driveFolderUrl = driveFolderUrl;
    }

    public User getAssignedTo() {
        return assignedTo;
    }

    public void setAssignedTo(User assignedTo) {
        this.assignedTo = assignedTo;
    }

    public OffsetDateTime getAssignedAt() {
        return assignedAt;
    }

    public void setAssignedAt(OffsetDateTime assignedAt) {
        this.assignedAt = assignedAt;
    }

    public User getAssignedBy() {
        return assignedBy;
    }

    public void setAssignedBy(User assignedBy) {
        this.assignedBy = assignedBy;
    }

    public LocalDate getMandateDate() {
        return mandateDate;
    }

    public void setMandateDate(LocalDate mandateDate) {
        this.mandateDate = mandateDate;
    }

    public String getRenewalStatus() {
        return renewalStatus;
    }

    public void setRenewalStatus(String renewalStatus) {
        this.renewalStatus = renewalStatus;
    }

    public String getCadence() {
        return cadence;
    }

    public void setCadence(String cadence) {
        this.cadence = cadence;
    }

    public OffsetDateTime getLastStatusAt() {
        return lastStatusAt;
    }

    public void setLastStatusAt(OffsetDateTime lastStatusAt) {
        this.lastStatusAt = lastStatusAt;
    }

    public String getMandateStatus() {
        return mandateStatus;
    }

    public void setMandateStatus(String mandateStatus) {
        this.mandateStatus = mandateStatus;
    }

    public BigDecimal getMandateFeePct() {
        return mandateFeePct;
    }

    public void setMandateFeePct(BigDecimal mandateFeePct) {
        this.mandateFeePct = mandateFeePct;
    }

    public Integer getMandateValidityMonths() {
        return mandateValidityMonths;
    }

    public void setMandateValidityMonths(Integer mandateValidityMonths) {
        this.mandateValidityMonths = mandateValidityMonths;
    }

    public BigDecimal getMandateMinFee() {
        return mandateMinFee;
    }

    public void setMandateMinFee(BigDecimal mandateMinFee) {
        this.mandateMinFee = mandateMinFee;
    }

    public String getMandateTrigger() {
        return mandateTrigger;
    }

    public void setMandateTrigger(String mandateTrigger) {
        this.mandateTrigger = mandateTrigger;
    }

    public String getMandateExclusive() {
        return mandateExclusive;
    }

    public void setMandateExclusive(String mandateExclusive) {
        this.mandateExclusive = mandateExclusive;
    }

    public String getMandateText() {
        return mandateText;
    }

    public void setMandateText(String mandateText) {
        this.mandateText = mandateText;
    }

    public OffsetDateTime getMandateApprovedAt() {
        return mandateApprovedAt;
    }

    public void setMandateApprovedAt(OffsetDateTime mandateApprovedAt) {
        this.mandateApprovedAt = mandateApprovedAt;
    }

    public OffsetDateTime getMandateSentAt() {
        return mandateSentAt;
    }

    public void setMandateSentAt(OffsetDateTime mandateSentAt) {
        this.mandateSentAt = mandateSentAt;
    }

    public OffsetDateTime getMandateFwdAt() {
        return mandateFwdAt;
    }

    public void setMandateFwdAt(OffsetDateTime mandateFwdAt) {
        this.mandateFwdAt = mandateFwdAt;
    }

    public Long getVersion() {
        return version;
    }

    public void setVersion(Long version) {
        this.version = version;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public User getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(User updatedBy) {
        this.updatedBy = updatedBy;
    }

    public OffsetDateTime getDeletedAt() {
        return deletedAt;
    }

    public void setDeletedAt(OffsetDateTime deletedAt) {
        this.deletedAt = deletedAt;
    }
}
