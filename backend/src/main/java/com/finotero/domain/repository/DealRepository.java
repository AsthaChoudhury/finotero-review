package com.finotero.domain.repository;

import com.finotero.domain.entity.Deal;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DealRepository extends JpaRepository<Deal, UUID> {

    @Query("SELECT d FROM Deal d WHERE d.organization.id = :orgId AND d.deletedAt IS NULL")
    List<Deal> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT d FROM Deal d WHERE d.organization.id = :orgId AND d.assignedTo.id = :userId AND d.deletedAt IS NULL")
    List<Deal> findAllByOrganizationIdAndAssignedToId(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Query("SELECT d FROM Deal d WHERE d.id = :id AND d.organization.id = :orgId AND d.deletedAt IS NULL")
    Optional<Deal> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT d FROM Deal d WHERE d.company.id = :companyId AND d.organization.id = :orgId AND d.deletedAt IS NULL")
    List<Deal> findAllByCompanyIdAndOrganizationId(@Param("companyId") UUID companyId, @Param("orgId") UUID orgId);

    @Modifying
    @Query("UPDATE Deal d SET d.deletedAt = :at WHERE d.company.id = :companyId AND d.deletedAt IS NULL")
    int softDeleteByCompanyId(@Param("companyId") UUID companyId, @Param("at") OffsetDateTime at);

    @Query("SELECT d FROM Deal d LEFT JOIN d.assignedTo u WHERE d.organization.id = :orgId AND d.deletedAt IS NULL "
            + "AND (u.id = :userId OR u IS NULL)")
    List<Deal> findAllMineOrUnassigned(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE deals SET assigned_to = :userId, assigned_by = :userId, assigned_at = :at, "
            + "updated_by = :userId, updated_at = :at, version = version + 1 "
            + "WHERE id = :id AND organization_id = :orgId AND assigned_to IS NULL AND deleted_at IS NULL",
            nativeQuery = true)
    int claimIfUnassigned(@Param("id") UUID id, @Param("orgId") UUID orgId, @Param("userId") UUID userId,
            @Param("at") OffsetDateTime at);

    @Query("SELECT count(d) > 0 FROM Deal d WHERE d.company.id = :companyId AND d.organization.id = :orgId "
            + "AND d.assignedTo.id = :userId AND d.deletedAt IS NULL")
    boolean existsAssignedForCompany(@Param("companyId") UUID companyId, @Param("orgId") UUID orgId,
            @Param("userId") UUID userId);
}
