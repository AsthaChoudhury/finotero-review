package com.finotero.domain.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.LeadChangeRequest;
import com.finotero.domain.enums.ChangeRequestStatus;

@Repository
public interface ChangeRequestRepository extends JpaRepository<LeadChangeRequest, UUID> {

    @Query("SELECT c FROM LeadChangeRequest c WHERE c.id = :id AND c.lead.organization.id = :orgId")
    Optional<LeadChangeRequest> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT c FROM LeadChangeRequest c WHERE c.lead.id = :leadId AND c.lead.organization.id = :orgId ORDER BY c.requestedAt DESC")
    List<LeadChangeRequest> findAllByLeadIdAndOrganizationId(@Param("leadId") UUID leadId, @Param("orgId") UUID orgId);

    @Query("SELECT c FROM LeadChangeRequest c WHERE c.lead.organization.id = :orgId AND c.status = :status ORDER BY c.requestedAt")
    List<LeadChangeRequest> findAllByOrganizationIdAndStatus(@Param("orgId") UUID orgId,
            @Param("status") ChangeRequestStatus status);
}
