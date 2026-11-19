package com.finotero.domain.repository;

import com.finotero.domain.entity.CreditAnalysis;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CreditAnalysisRepository extends JpaRepository<CreditAnalysis, UUID> {

    @Query("SELECT a FROM CreditAnalysis a WHERE a.organization.id = :orgId AND a.deletedAt IS NULL ORDER BY a.createdAt DESC")
    List<CreditAnalysis> findAllActive(@Param("orgId") UUID orgId);

    @Query("SELECT a FROM CreditAnalysis a WHERE a.id = :id AND a.organization.id = :orgId AND a.deletedAt IS NULL")
    Optional<CreditAnalysis> findActive(@Param("id") UUID id, @Param("orgId") UUID orgId);
}
