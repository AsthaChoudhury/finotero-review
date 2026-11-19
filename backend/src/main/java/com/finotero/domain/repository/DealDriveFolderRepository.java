package com.finotero.domain.repository;

import com.finotero.domain.entity.DealDriveFolder;
import com.finotero.domain.enums.DocumentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface DealDriveFolderRepository extends JpaRepository<DealDriveFolder, UUID> {

    @Query(value = "SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))) l", nativeQuery = true)
    int lockForDeal(@Param("key") String key);

    @Modifying
    @Query(value = "UPDATE deals SET drive_folder_id = :folderId, drive_folder_url = :folderUrl WHERE id = :dealId",
            nativeQuery = true)
    int setDealFolder(@Param("dealId") UUID dealId, @Param("folderId") String folderId,
            @Param("folderUrl") String folderUrl);

    @Query("SELECT f FROM DealDriveFolder f JOIN FETCH f.checklistItem WHERE f.deal.id = :dealId")
    List<DealDriveFolder> findAllByDealId(@Param("dealId") UUID dealId);

    @Query("SELECT f FROM DealDriveFolder f JOIN FETCH f.deal d JOIN FETCH d.company c JOIN FETCH f.checklistItem i "
            + "WHERE d.deletedAt IS NULL AND c.deletedAt IS NULL AND NOT EXISTS ("
            + "SELECT 1 FROM CompanyDocument cd WHERE cd.company = c AND cd.checklistItem = i "
            + "AND cd.status IN :done)")
    List<DealDriveFolder> findAllAwaitingFiles(@Param("done") Collection<DocumentStatus> done);
}
