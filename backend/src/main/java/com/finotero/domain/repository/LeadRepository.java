package com.finotero.domain.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.Lead;

@Repository
public interface LeadRepository extends JpaRepository<Lead, UUID> {

    @Query("SELECT l FROM Lead l WHERE l.id = :id AND l.organization.id = :orgId AND l.deletedAt IS NULL")
    Optional<Lead> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT l FROM Lead l WHERE l.organization.id = :orgId AND l.deletedAt IS NULL")
    List<Lead> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT l FROM Lead l WHERE l.organization.id = :orgId AND l.assignedTo.id = :userId AND l.deletedAt IS NULL")
    List<Lead> findAllByOrganizationIdAndAssignedToId(@Param("orgId") UUID orgId, @Param("userId") UUID userId);
}
