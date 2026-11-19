package com.finotero.domain.repository;

import com.finotero.domain.entity.Meeting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MeetingRepository extends JpaRepository<Meeting, UUID> {

    @Query("SELECT m FROM Meeting m WHERE m.organization.id = :orgId AND m.deletedAt IS NULL ORDER BY m.meetingAt")
    List<Meeting> findAllActive(@Param("orgId") UUID orgId);

    @Query("SELECT m FROM Meeting m LEFT JOIN m.deal d WHERE m.organization.id = :orgId AND m.deletedAt IS NULL "
            + "AND (m.createdBy.id = :userId OR d.assignedTo.id = :userId) ORDER BY m.meetingAt")
    List<Meeting> findAllActiveForUser(@Param("orgId") UUID orgId, @Param("userId") UUID userId);

    @Query("SELECT m FROM Meeting m WHERE m.id = :id AND m.organization.id = :orgId AND m.deletedAt IS NULL")
    Optional<Meeting> findActive(@Param("id") UUID id, @Param("orgId") UUID orgId);
}
