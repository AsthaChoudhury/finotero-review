package com.finotero.domain.service.impl;

import com.finotero.domain.dto.lender.LenderContactRequest;
import com.finotero.domain.dto.lender.LenderRequest;
import com.finotero.domain.dto.lender.LenderResponse;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.LenderRepository;
import com.finotero.domain.repository.OrganizationRepository;
import com.finotero.domain.repository.UserRepository;
import com.finotero.domain.service.LenderService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class LenderServiceImpl implements LenderService {

    private final LenderRepository lenderRepository;
    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;

    public LenderServiceImpl(LenderRepository lenderRepository,
            OrganizationRepository organizationRepository,
            UserRepository userRepository) {
        this.lenderRepository = lenderRepository;
        this.organizationRepository = organizationRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<LenderResponse> getAllLenders(UUID orgId) {
        return lenderRepository.findAllByOrganizationId(orgId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public LenderResponse getLenderById(UUID id, UUID orgId) {
        Lender lender = lenderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", id));
        return mapToResponse(lender);
    }

    @Override
    @Transactional
    public LenderResponse createLender(LenderRequest request, UUID orgId, UUID userId) {
        Organization organization = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization", "id", orgId));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        Lender lender = new Lender();
        lender.setOrganization(organization);
        lender.setCreatedBy(currentUser);
        lender.setUpdatedBy(currentUser);

        mapRequestToEntity(request, lender);

        Lender saved = lenderRepository.save(lender);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public LenderResponse updateLender(UUID id, LenderRequest request, UUID orgId, UUID userId) {
        Lender lender = lenderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        mapRequestToEntity(request, lender);
        lender.setUpdatedBy(currentUser);

        Lender updated = lenderRepository.save(lender);
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public LenderResponse updateContact(UUID id, LenderContactRequest request, UUID orgId, UUID userId) {
        Lender lender = lenderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        lender.setSpocName(blankToNull(request.spoc()));
        lender.setSpocEmail(blankToNull(request.email()));
        lender.setUpdatedBy(currentUser);
        return mapToResponse(lenderRepository.save(lender));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    @Override
    @Transactional
    public void softDeleteLender(UUID id, UUID orgId, UUID userId) {
        Lender lender = lenderRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Lender", "id", id));
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        lender.setDeletedAt(OffsetDateTime.now());
        lender.setUpdatedBy(currentUser);
        lenderRepository.save(lender);
    }

    private void mapRequestToEntity(LenderRequest request, Lender lender) {
        lender.setName(request.name());
        lender.setSpocName(request.spoc());
        lender.setSpocEmail(request.email());
        lender.setPayoutPercentage(request.payoutPct());
        lender.setAgreementStatus(request.agrStatus() != null ? request.agrStatus() : "pending");
        lender.setAgreementText(request.agreementText());
        lender.setAgreementDate(request.agrDate());
        lender.setAgreementValidityMonths(request.agrValidityM());
        lender.setApprovedAt(request.approvedAt());
        lender.setSentAt(request.sentAt());
        lender.setLiveAt(request.liveAt());
    }

    private LenderResponse mapToResponse(Lender lender) {
        return new LenderResponse(
                lender.getId(),
                lender.getOrganization().getId(),
                lender.getName(),
                lender.getSpocName(),
                lender.getSpocEmail(),
                lender.getPayoutPercentage(),
                lender.getAgreementStatus(),
                lender.getAgreementText(),
                lender.getAgreementDate(),
                lender.getAgreementValidityMonths(),
                lender.getApprovedAt(),
                lender.getSentAt(),
                lender.getLiveAt(),
                lender.getCreatedAt(),
                lender.getUpdatedAt());
    }
}
