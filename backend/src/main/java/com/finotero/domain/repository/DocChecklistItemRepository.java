package com.finotero.domain.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.EntityType;

@Repository
public interface DocChecklistItemRepository extends JpaRepository<DocChecklistItem, UUID> {

    @Query("SELECT d FROM DocChecklistItem d WHERE d.id = :id AND d.organization.id = :orgId")
    Optional<DocChecklistItem> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT d FROM DocChecklistItem d WHERE d.organization.id = :orgId AND d.isActive = true ORDER BY d.entityType, d.sortOrder")
    List<DocChecklistItem> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT d FROM DocChecklistItem d WHERE d.organization.id = :orgId AND d.entityType = :entityType AND d.isActive = true ORDER BY d.sortOrder")
    List<DocChecklistItem> findAllByOrganizationIdAndEntityType(@Param("orgId") UUID orgId,
            @Param("entityType") EntityType entityType);

    @Query("SELECT d FROM DocChecklistItem d WHERE d.organization.id = :orgId AND d.scope = :scope AND d.isActive = true ORDER BY d.entityType, d.sortOrder")
    List<DocChecklistItem> findAllByOrganizationIdAndScope(@Param("orgId") UUID orgId,
            @Param("scope") ChecklistScope scope);

    @Query("SELECT COUNT(d) FROM DocChecklistItem d WHERE d.organization.id = :orgId AND d.scope = :scope")
    long countByOrganizationIdAndScope(@Param("orgId") UUID orgId, @Param("scope") ChecklistScope scope);
}
