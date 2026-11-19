package com.finotero.domain.entity;

import com.finotero.domain.enums.ImportBatchStatus;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "import_batches")
public class ImportBatch {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Column(name = "source_filename", nullable = false)
    private String sourceFilename;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ImportBatchStatus status = ImportBatchStatus.PENDING_REVIEW;

    @Column(name = "total_rows", nullable = false)
    private Integer totalRows = 0;

    @Column(name = "ready_rows", nullable = false)
    private Integer readyRows = 0;

    @Column(name = "review_rows", nullable = false)
    private Integer reviewRows = 0;

    @Column(name = "error_rows", nullable = false)
    private Integer errorRows = 0;

    @Column(name = "created_rows", nullable = false)
    private Integer createdRows = 0;

    @Column(name = "skipped_rows", nullable = false)
    private Integer skippedRows = 0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "committed_at")
    private OffsetDateTime committedAt;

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

    public String getSourceFilename() {
        return sourceFilename;
    }

    public void setSourceFilename(String sourceFilename) {
        this.sourceFilename = sourceFilename;
    }

    public ImportBatchStatus getStatus() {
        return status;
    }

    public void setStatus(ImportBatchStatus status) {
        this.status = status;
    }

    public Integer getTotalRows() {
        return totalRows;
    }

    public void setTotalRows(Integer totalRows) {
        this.totalRows = totalRows;
    }

    public Integer getReadyRows() {
        return readyRows;
    }

    public void setReadyRows(Integer readyRows) {
        this.readyRows = readyRows;
    }

    public Integer getReviewRows() {
        return reviewRows;
    }

    public void setReviewRows(Integer reviewRows) {
        this.reviewRows = reviewRows;
    }

    public Integer getErrorRows() {
        return errorRows;
    }

    public void setErrorRows(Integer errorRows) {
        this.errorRows = errorRows;
    }

    public Integer getCreatedRows() {
        return createdRows;
    }

    public void setCreatedRows(Integer createdRows) {
        this.createdRows = createdRows;
    }

    public Integer getSkippedRows() {
        return skippedRows;
    }

    public void setSkippedRows(Integer skippedRows) {
        this.skippedRows = skippedRows;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getCommittedAt() {
        return committedAt;
    }

    public void setCommittedAt(OffsetDateTime committedAt) {
        this.committedAt = committedAt;
    }
}
