package com.finotero.domain.repository;

import com.finotero.domain.entity.ImportRow;
import com.finotero.domain.enums.ImportRowStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ImportRowRepository extends JpaRepository<ImportRow, UUID> {

    List<ImportRow> findAllByBatchIdOrderBySheetNameAscRowNumberAsc(UUID batchId);

    List<ImportRow> findAllByBatchIdAndRowStatusOrderBySheetNameAscRowNumberAsc(UUID batchId,
            ImportRowStatus rowStatus);

    @Query("SELECT r FROM ImportRow r WHERE r.id = :id AND r.batch.id = :batchId")
    Optional<ImportRow> findByIdAndBatchId(@Param("id") UUID id, @Param("batchId") UUID batchId);
}
