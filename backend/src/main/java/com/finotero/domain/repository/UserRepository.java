package com.finotero.domain.repository;

import com.finotero.domain.entity.User;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    @Query("SELECT u FROM User u WHERE lower(u.email) = lower(:email) AND u.deletedAt IS NULL")
    Optional<User> findByEmail(@Param("email") String email);

    @Query("SELECT u FROM User u WHERE u.id = :id AND u.organization.id = :orgId AND u.deletedAt IS NULL")
    Optional<User> findByIdAndOrganizationId(@Param("id") UUID id, @Param("orgId") UUID orgId);

    @Query("SELECT u FROM User u WHERE u.organization.id = :orgId AND u.deletedAt IS NULL")
    List<User> findAllByOrganizationId(@Param("orgId") UUID orgId);

    @Query("SELECT count(u) > 0 FROM User u WHERE lower(u.email) = lower(:email)")
    boolean existsByEmail(@Param("email") String email);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE users SET failed_logins = failed_logins + 1, "
            + "locked_until = CASE WHEN failed_logins + 1 >= :maxFailures THEN :lockUntil ELSE locked_until END "
            + "WHERE lower(email) = lower(:email) AND deleted_at IS NULL", nativeQuery = true)
    int recordFailedLogin(@Param("email") String email, @Param("maxFailures") int maxFailures,
            @Param("lockUntil") OffsetDateTime lockUntil);

    Page<User> findAll(Pageable pageable);
}