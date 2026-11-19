package com.finotero.domain.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.CompanyDocument;

@Repository
public interface CompanyDocumentRepository extends JpaRepository<CompanyDocument, UUID> {

    List<CompanyDocument> findAllByCompanyId(UUID companyId);

    @Query("SELECT d FROM CompanyDocument d WHERE d.company.id = :companyId AND d.checklistItem.id = :checklistItemId")
    Optional<CompanyDocument> findByCompanyIdAndChecklistItemId(@Param("companyId") UUID companyId,
            @Param("checklistItemId") UUID checklistItemId);

    @Query("SELECT d FROM CompanyDocument d JOIN FETCH d.checklistItem JOIN FETCH d.company c "
            + "WHERE c.organization.id = :orgId AND c.deletedAt IS NULL")
    List<CompanyDocument> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT d FROM CompanyDocument d JOIN FETCH d.checklistItem JOIN FETCH d.company c "
            + "WHERE c.organization.id = :orgId AND c.deletedAt IS NULL AND " + CompanyRepository.AGENT_CAN_SEE)
    List<CompanyDocument> findAllVisibleToAgent(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Modifying
    @Query(value = "INSERT INTO company_documents (company_id, checklist_item_id) VALUES (:companyId, :checklistItemId) "
            + "ON CONFLICT (company_id, checklist_item_id) DO NOTHING", nativeQuery = true)
    void ensureRow(@Param("companyId") UUID companyId, @Param("checklistItemId") UUID checklistItemId);
}
