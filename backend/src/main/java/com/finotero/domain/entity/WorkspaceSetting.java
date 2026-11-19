package com.finotero.domain.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workspace_settings")
public class WorkspaceSetting {

    @Id
    @Column(name = "organization_id")
    private UUID organizationId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "organization_id")
    private Organization organization;

    @Column(name = "default_product")
    private String defaultProduct;

    @Column(name = "rem_push_days", nullable = false)
    private Integer remPushDays = 3;

    @Column(name = "rem_default_win", nullable = false)
    private String remDefaultWin = "now";

    @Column(name = "data_version", nullable = false)
    private Integer dataVersion = 1;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public UUID getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(UUID organizationId) {
        this.organizationId = organizationId;
    }

    public Organization getOrganization() {
        return organization;
    }

    public void setOrganization(Organization organization) {
        this.organization = organization;
    }

    public String getDefaultProduct() {
        return defaultProduct;
    }

    public void setDefaultProduct(String defaultProduct) {
        this.defaultProduct = defaultProduct;
    }

    public Integer getDataVersion() {
        return dataVersion;
    }

    public void setDataVersion(Integer dataVersion) {
        this.dataVersion = dataVersion;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Integer getRemPushDays() {
        return remPushDays;
    }

    public void setRemPushDays(Integer remPushDays) {
        this.remPushDays = remPushDays;
    }

    public String getRemDefaultWin() {
        return remDefaultWin;
    }

    public void setRemDefaultWin(String remDefaultWin) {
        this.remDefaultWin = remDefaultWin;
    }
}
