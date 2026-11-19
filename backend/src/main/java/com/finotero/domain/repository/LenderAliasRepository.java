package com.finotero.domain.repository;

import com.finotero.domain.entity.LenderAlias;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface LenderAliasRepository extends JpaRepository<LenderAlias, UUID> {

    @Query("SELECT la FROM LenderAlias la WHERE la.organization.id = :orgId AND lower(la.alias) = lower(:alias)")
    Optional<LenderAlias> findByOrganizationIdAndAlias(@Param("orgId") UUID orgId, @Param("alias") String alias);

    List<LenderAlias> findAllByOrganizationId(UUID orgId);
}
