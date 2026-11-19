package com.finotero.domain.repository;

import com.finotero.domain.entity.WorkspaceSetting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface WorkspaceSettingRepository extends JpaRepository<WorkspaceSetting, UUID> {
}
