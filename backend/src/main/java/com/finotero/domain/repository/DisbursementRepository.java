package com.finotero.domain.repository;

import com.finotero.domain.entity.Disbursement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DisbursementRepository extends JpaRepository<Disbursement, UUID> {

    @Query("SELECT d FROM Disbursement d WHERE d.organizationId = :orgId AND d.deletedAt IS NULL "
            + "AND d.application.deletedAt IS NULL ORDER BY d.disbursedOn")
    List<Disbursement> findAllActive(@Param("orgId") UUID orgId);

    @Query("SELECT d FROM Disbursement d WHERE d.organizationId = :orgId AND d.deletedAt IS NULL "
            + "AND d.application.deletedAt IS NULL AND d.application.deal.assignedTo.id = :userId ORDER BY d.disbursedOn")
    List<Disbursement> findAllActiveForAssignee(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Query("SELECT d FROM Disbursement d WHERE d.id = :id AND d.organizationId = :orgId AND d.deletedAt IS NULL")
    Optional<Disbursement> findActive(@Param("id") UUID id, @Param("orgId") UUID orgId);
}
