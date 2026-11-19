package com.finotero.domain.repository;

import com.finotero.domain.entity.Communication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface CommunicationRepository extends JpaRepository<Communication, UUID> {

    @Query("SELECT c FROM Communication c WHERE c.organizationId = :orgId AND c.companyId = :companyId ORDER BY c.createdAt DESC")
    List<Communication> findForCompany(@Param("orgId") UUID orgId, @Param("companyId") UUID companyId);
}
