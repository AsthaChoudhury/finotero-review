package com.finotero.domain.repository;

import com.finotero.domain.entity.Company;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CompanyRepository extends JpaRepository<Company, UUID> {

    String AGENT_CAN_SEE = "(c.createdBy.id = :userId "
            + "OR EXISTS (SELECT 1 FROM Deal d LEFT JOIN d.assignedTo u WHERE d.company = c AND d.deletedAt IS NULL "
            + "AND (u IS NULL OR u.id = :userId)) "
            + "OR EXISTS (SELECT 1 FROM Lead l WHERE l.convertedDeal.company = c AND l.assignedTo.id = :userId "
            + "AND l.deletedAt IS NULL))";

    @Query("SELECT c FROM Company c WHERE c.organization.id = :orgId AND c.deletedAt IS NULL")
    List<Company> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT c FROM Company c WHERE c.id = :id AND c.organization.id = :orgId AND c.deletedAt IS NULL")
    Optional<Company> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT c FROM Company c WHERE c.organization.id = :orgId AND c.deletedAt IS NULL AND " + AGENT_CAN_SEE)
    List<Company> findAllVisibleToAgent(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Query("SELECT count(c) > 0 FROM Company c WHERE c.id = :id AND c.organization.id = :orgId AND c.deletedAt IS NULL AND "
            + AGENT_CAN_SEE)
    boolean isVisibleToAgent(@Param("id") UUID id, @Param("orgId") UUID orgId, @Param("userId") UUID userId);
}
