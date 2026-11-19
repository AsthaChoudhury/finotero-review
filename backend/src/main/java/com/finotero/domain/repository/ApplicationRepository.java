package com.finotero.domain.repository;

import com.finotero.domain.entity.Application;
import com.finotero.domain.enums.ApplicationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

public interface ApplicationRepository extends JpaRepository<Application, UUID>, JpaSpecificationExecutor<Application> {

        Optional<Application> findByIdAndOrganizationIdAndDeletedAtIsNull(UUID id, UUID organizationId);

        Page<Application> findAllByOrganizationIdAndDeletedAtIsNull(UUID organizationId, Pageable pageable);

        Page<Application> findAllByOrganizationIdAndStatusAndDeletedAtIsNull(UUID organizationId,
                        ApplicationStatus status,
                        Pageable pageable);

        @Query("SELECT a FROM Application a WHERE a.organizationId = :orgId AND a.deal.assignedTo.id = :userId AND a.deletedAt IS NULL")
        Page<Application> findAllByOrganizationIdAndAssignedUserAndDeletedAtIsNull(@Param("orgId") UUID organizationId,
                        @Param("userId") UUID userId, Pageable pageable);

        @Query("SELECT a FROM Application a WHERE a.organizationId = :orgId AND a.status = :status AND a.deal.assignedTo.id = :userId AND a.deletedAt IS NULL")
        Page<Application> findAllByOrganizationIdAndStatusAndAssignedUserAndDeletedAtIsNull(
                        @Param("orgId") UUID organizationId, @Param("status") ApplicationStatus status,
                        @Param("userId") UUID userId, Pageable pageable);

        @Query("SELECT COUNT(a) > 0 FROM Application a WHERE a.deal.id = :dealId AND a.lender.id = :lenderId AND a.product.id = :productId AND a.organizationId = :orgId AND a.deletedAt IS NULL AND a.status NOT IN ('REJECTED', 'CUSTREJ', 'DISBURSED')")
        boolean existsActiveApplication(@Param("dealId") UUID dealId, @Param("lenderId") UUID lenderId,
                        @Param("productId") UUID productId, @Param("orgId") UUID organizationId);

        @Modifying
        @Query("UPDATE Application a SET a.deletedAt = :at WHERE a.deal.id = :dealId AND a.deletedAt IS NULL")
        int softDeleteByDealId(@Param("dealId") UUID dealId, @Param("at") OffsetDateTime at);

        @Modifying
        @Query("UPDATE Application a SET a.deletedAt = :at WHERE a.deletedAt IS NULL "
                        + "AND a.deal.id IN (SELECT d.id FROM Deal d WHERE d.company.id = :companyId)")
        int softDeleteByCompanyId(@Param("companyId") UUID companyId, @Param("at") OffsetDateTime at);
}
