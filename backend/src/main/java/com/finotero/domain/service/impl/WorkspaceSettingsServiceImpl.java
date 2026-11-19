package com.finotero.domain.service.impl;

import com.finotero.domain.dto.settings.WorkspaceSettingsRequest;
import com.finotero.domain.dto.settings.WorkspaceSettingsResponse;
import com.finotero.domain.entity.WorkspaceSetting;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.ProductRepository;
import com.finotero.domain.repository.WorkspaceSettingRepository;
import com.finotero.domain.service.WorkspaceSettingsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class WorkspaceSettingsServiceImpl implements WorkspaceSettingsService {

    private final WorkspaceSettingRepository settingRepository;
    private final OrganizationRepository organizationRepository;
    private final ProductRepository productRepository;

    public WorkspaceSettingsServiceImpl(WorkspaceSettingRepository settingRepository,
            OrganizationRepository organizationRepository, ProductRepository productRepository) {
        this.settingRepository = settingRepository;
        this.organizationRepository = organizationRepository;
        this.productRepository = productRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public WorkspaceSettingsResponse getSettings(UUID orgId) {
        return settingRepository.findById(orgId).map(this::toResponse)
                .orElseGet(() -> toResponse(new WorkspaceSetting()));
    }

    @Override
    @Transactional
    public WorkspaceSettingsResponse updateSettings(WorkspaceSettingsRequest request, UUID orgId) {
        WorkspaceSetting s = settingRepository.findById(orgId).orElseGet(() -> {
            WorkspaceSetting fresh = new WorkspaceSetting();
            fresh.setOrganization(organizationRepository.findById(orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId)));
            return fresh;
        });
        if (request.defaultProductId() != null) {
            productRepository.findByIdAndOrganizationId(request.defaultProductId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Product", "id", request.defaultProductId()));
        }
        s.setDefaultProduct(request.defaultProductId() == null ? null : request.defaultProductId().toString());
        s.setRemPushDays(request.remPushDays());
        s.setRemDefaultWin(request.remDefaultWin());
        return toResponse(settingRepository.save(s));
    }

    private WorkspaceSettingsResponse toResponse(WorkspaceSetting s) {
        UUID product = null;
        try {
            product = s.getDefaultProduct() == null ? null : UUID.fromString(s.getDefaultProduct());
        } catch (IllegalArgumentException legacyCode) {
        }
        return new WorkspaceSettingsResponse(product, s.getRemPushDays(), s.getRemDefaultWin(), s.getUpdatedAt());
    }
}
