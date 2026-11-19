package com.finotero.domain.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.finotero.domain.entity.UserSession;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSession, UUID> {

    @Query("SELECT s FROM UserSession s WHERE s.refreshTokenHash = :hash AND s.revokedAt IS NULL")
    Optional<UserSession> findByRefreshTokenHashAndRevokedAtIsNull(@Param("hash") String hash);

    @Query("SELECT u FROM UserSession s JOIN s.user u WHERE s.id = :id AND s.revokedAt IS NULL "
            + "AND s.expiresAt > :now AND u.deletedAt IS NULL")
    Optional<com.finotero.domain.entity.User> findUserOfLiveSession(@Param("id") UUID id,
            @Param("now") OffsetDateTime now);

    @Query("SELECT s FROM UserSession s WHERE s.user.id = :userId AND s.revokedAt IS NULL")
    List<UserSession> findAllByUserIdAndRevokedAtIsNull(@Param("userId") UUID userId);

    @Modifying
    @Query("UPDATE UserSession s SET s.revokedAt = :at WHERE s.id = :id AND s.revokedAt IS NULL")
    int revokeIfLive(@Param("id") UUID id, @Param("at") OffsetDateTime at);
}
