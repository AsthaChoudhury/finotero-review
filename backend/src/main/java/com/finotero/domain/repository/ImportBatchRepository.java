package com.finotero.domain.repository;

import com.finotero.domain.entity.ImportBatch;
import com.finotero.domain.enums.ImportBatchStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ImportBatchRepository extends JpaRepository<ImportBatch, UUID> {

    @Query("SELECT b FROM ImportBatch b WHERE b.id = :id AND b.organization.id = :orgId")
    Optional<ImportBatch> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT b FROM ImportBatch b WHERE b.organization.id = :orgId ORDER BY b.createdAt DESC")
    List<ImportBatch> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Modifying
    @Query("UPDATE ImportBatch b SET b.status = :to WHERE b.id = :id AND b.organization.id = :orgId AND b.status = :from")
    int moveStatus(@Param("id") UUID id, @Param("orgId") UUID orgId, @Param("from") ImportBatchStatus from,
            @Param("to") ImportBatchStatus to);
}
