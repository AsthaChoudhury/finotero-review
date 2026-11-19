package com.finotero.domain.service.impl;

import com.finotero.domain.dto.disbursement.DisbursementRequest;
import com.finotero.domain.dto.disbursement.DisbursementResponse;
import com.finotero.domain.entity.Application;
import com.finotero.domain.entity.Disbursement;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.ApplicationRepository;
import com.finotero.domain.repository.DisbursementRepository;
import com.finotero.domain.service.DisbursementService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class DisbursementServiceImpl implements DisbursementService {

    private static final Set<ApplicationStatus> DISBURSABLE = EnumSet.of(
            ApplicationStatus.SANCTION, ApplicationStatus.TS, ApplicationStatus.DISBPEND, ApplicationStatus.DISBURSED);

    private final DisbursementRepository disbursementRepository;
    private final ApplicationRepository applicationRepository;

    public DisbursementServiceImpl(DisbursementRepository disbursementRepository,
            ApplicationRepository applicationRepository) {
        this.disbursementRepository = disbursementRepository;
        this.applicationRepository = applicationRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DisbursementResponse> getDisbursements(UUID orgId, UUID userId, boolean isAdmin) {
        List<Disbursement> rows = isAdmin
                ? disbursementRepository.findAllActive(orgId)
                : disbursementRepository.findAllActiveForAssignee(orgId, userId);
        return rows.stream().map(this::toResponse).toList();
    }

    @Override
    @Transactional
    public DisbursementResponse addDisbursement(UUID applicationId, DisbursementRequest request, UUID orgId,
            UUID userId, boolean isAdmin) {
        Application app = applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(applicationId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));
        assertAssigned(app, userId, isAdmin);
        if (!DISBURSABLE.contains(app.getStatus())) {
            throw new BadRequestException("Money can only be recorded once the file is sanctioned");
        }

        Disbursement d = new Disbursement();
        d.setOrganizationId(orgId);
        d.setApplication(app);
        d.setDisbursedOn(request.disbursedOn());
        d.setAmount(request.amount());
        d.setReference(request.reference() == null || request.reference().isBlank() ? null : request.reference().trim());
        d.setCreatedBy(userId);
        return toResponse(disbursementRepository.save(d));
    }

    @Override
    @Transactional
    public void deleteDisbursement(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
        Disbursement d = disbursementRepository.findActive(id, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Disbursement", "id", id));
        assertAssigned(d.getApplication(), userId, isAdmin);
        d.setDeletedAt(OffsetDateTime.now());
        disbursementRepository.save(d);
    }

    private void assertAssigned(Application app, UUID userId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        User assignedTo = app.getDeal().getAssignedTo();
        if (assignedTo == null || !assignedTo.getId().equals(userId)) {
            throw new AccessDeniedException("You are not assigned to this deal");
        }
    }

    private DisbursementResponse toResponse(Disbursement d) {
        return new DisbursementResponse(d.getId(), d.getApplication().getId(), d.getDisbursedOn(), d.getAmount(),
                d.getReference(), d.getCreatedBy(), d.getCreatedAt());
    }
}
