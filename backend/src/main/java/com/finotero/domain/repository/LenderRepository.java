package com.finotero.domain.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.Lender;

@Repository
public interface LenderRepository extends JpaRepository<Lender, UUID> {
    @Query("SELECT u FROM Lender u WHERE u.id = :id AND u.organization.id = :orgId AND u.deletedAt IS NULL")
    Optional<Lender> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT u FROM Lender u WHERE u.organization.id = :orgId AND u.deletedAt IS NULL")
    List<Lender> findAllByOrganizationId(@Param("orgId") UUID orgId);

}
