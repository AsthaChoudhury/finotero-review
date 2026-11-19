package com.finotero.domain.service.impl;

import com.finotero.domain.dto.*;
import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.dto.application.StageHistoryResponseDto;
import com.finotero.domain.dto.application.UpdateApplicationRequestDto;
import com.finotero.domain.entity.*;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.mapper.ApplicationMapper;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.ApplicationService;
import com.finotero.domain.service.drive.DocsStageReachedEvent;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

@Service
@Transactional
public class ApplicationServiceImpl implements ApplicationService {

        private final ApplicationRepository applicationRepository;
        private final ApplicationStageHistoryRepository historyRepository;
        private final DealRepository dealRepository;
        private final LenderRepository lenderRepository;
        private final ProductRepository productRepository;
        private final ApplicationMapper applicationMapper;
        private final Clock clock;
        private final ApplicationEventPublisher events;

        private static final Map<ApplicationStatus, Set<ApplicationStatus>> ALLOWED_TRANSITIONS = new EnumMap<>(
                        ApplicationStatus.class);

        static {
                ALLOWED_TRANSITIONS.put(ApplicationStatus.MEETING,
                                Set.of(ApplicationStatus.MANDATE, ApplicationStatus.HOLD,
                                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.MANDATE,
                                Set.of(ApplicationStatus.DOCS, ApplicationStatus.HOLD,
                                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.DOCS, Set.of(ApplicationStatus.LOGIN, ApplicationStatus.HOLD,
                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.LOGIN,
                                Set.of(ApplicationStatus.FEEDBACK, ApplicationStatus.QUERIES,
                                                ApplicationStatus.HOLD, ApplicationStatus.REJECTED,
                                                ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.FEEDBACK,
                                Set.of(ApplicationStatus.QUERIES, ApplicationStatus.PD,
                                                ApplicationStatus.HOLD, ApplicationStatus.REJECTED,
                                                ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.QUERIES,
                                Set.of(ApplicationStatus.FEEDBACK, ApplicationStatus.PD,
                                                ApplicationStatus.HOLD, ApplicationStatus.REJECTED,
                                                ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.PD,
                                Set.of(ApplicationStatus.LEGAL, ApplicationStatus.SANCTION,
                                                ApplicationStatus.HOLD, ApplicationStatus.REJECTED,
                                                ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.LEGAL,
                                Set.of(ApplicationStatus.SANCTION, ApplicationStatus.HOLD,
                                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.SANCTION, Set.of(ApplicationStatus.TS, ApplicationStatus.HOLD,
                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.TS, Set.of(ApplicationStatus.DISBPEND, ApplicationStatus.HOLD,
                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.DISBPEND,
                                Set.of(ApplicationStatus.DISBURSED, ApplicationStatus.HOLD,
                                                ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ));
                ALLOWED_TRANSITIONS.put(ApplicationStatus.HOLD,
                                Set.of(ApplicationStatus.MEETING, ApplicationStatus.MANDATE, ApplicationStatus.DOCS,
                                                ApplicationStatus.LOGIN, ApplicationStatus.FEEDBACK,
                                                ApplicationStatus.QUERIES,
                                                ApplicationStatus.PD, ApplicationStatus.LEGAL,
                                                ApplicationStatus.SANCTION, ApplicationStatus.TS,
                                                ApplicationStatus.DISBPEND, ApplicationStatus.REJECTED,
                                                ApplicationStatus.CUSTREJ));
        }

        public ApplicationServiceImpl(ApplicationRepository applicationRepository,
                        ApplicationStageHistoryRepository historyRepository,
                        DealRepository dealRepository,
                        LenderRepository lenderRepository,
                        ProductRepository productRepository,
                        ApplicationMapper applicationMapper,
                        Clock clock,
                        ApplicationEventPublisher events) {
                this.applicationRepository = applicationRepository;
                this.historyRepository = historyRepository;
                this.dealRepository = dealRepository;
                this.lenderRepository = lenderRepository;
                this.productRepository = productRepository;
                this.applicationMapper = applicationMapper;
                this.clock = clock;
                this.events = events;
        }

        @Override
        @Transactional(readOnly = true)
        public Page<ApplicationResponseDto> getApplications(UUID orgId, ApplicationStatus status, Pageable pageable,
                        UUID currentUserId, boolean isAdmin) {
                if (isAdmin) {
                        if (status != null) {
                                return applicationRepository
                                                .findAllByOrganizationIdAndStatusAndDeletedAtIsNull(orgId, status, pageable)
                                                .map(applicationMapper::toDto);
                        }
                        return applicationRepository.findAllByOrganizationIdAndDeletedAtIsNull(orgId, pageable)
                                        .map(applicationMapper::toDto);
                }
                if (status != null) {
                        return applicationRepository
                                        .findAllByOrganizationIdAndStatusAndAssignedUserAndDeletedAtIsNull(orgId, status,
                                                        currentUserId, pageable)
                                        .map(applicationMapper::toDto);
                }
                return applicationRepository
                                .findAllByOrganizationIdAndAssignedUserAndDeletedAtIsNull(orgId, currentUserId, pageable)
                                .map(applicationMapper::toDto);
        }

        @Override
        @Transactional(readOnly = true)
        public ApplicationResponseDto getApplicationById(UUID id, UUID orgId, UUID currentUserId, boolean isAdmin) {
                Application app = applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(id, orgId)
                                .orElseThrow(() -> new EntityNotFoundException("Application not found: " + id));
                assertVisible(app, currentUserId, isAdmin);
                return applicationMapper.toDto(app);
        }

        @Override
        public ApplicationResponseDto createApplication(CreateApplicationRequestDto dto, UUID orgId, UUID userId,
                        boolean isAdmin) {
                Deal deal = dealRepository.findByIdAndOrganizationId(dto.dealId(), orgId)
                                .orElseThrow(() -> new EntityNotFoundException(
                                                "Deal not found or invalid organization"));

                if (!isAdmin && (deal.getAssignedTo() == null || !deal.getAssignedTo().getId().equals(userId))) {
                        throw new AccessDeniedException("You are not assigned to this deal");
                }

                Lender lender = lenderRepository.findByIdAndOrganizationId(dto.lenderId(), orgId)
                                .orElseThrow(() -> new EntityNotFoundException(
                                                "Lender not found or invalid organization"));

                Product product = productRepository.findByIdAndOrganizationId(dto.productId(), orgId)
                                .orElseThrow(() -> new EntityNotFoundException(
                                                "Product not found or invalid organization"));

                if (applicationRepository.existsActiveApplication(deal.getId(), lender.getId(), product.getId(),
                                orgId)) {
                        throw new IllegalArgumentException(
                                        "An active application already exists for this deal, lender, and product.");
                }

                Application app = new Application();
                app.setOrganizationId(orgId);
                app.setDeal(deal);
                app.setLender(lender);
                app.setProduct(product);
                app.setStatus(ApplicationStatus.MEETING);
                app.setLoggedAmount(dto.loggedAmount());
                app.setLenderRemarks(dto.lenderRemarks());
                app.setNextAction(dto.nextAction());
                app.setNextActionDate(dto.nextActionDate());
                app.setCreatedBy(userId);

                Application savedApp;
                try {
                        savedApp = applicationRepository.saveAndFlush(app);
                } catch (DataIntegrityViolationException e) {
                        throw new IllegalArgumentException(
                                        "An active application already exists for this deal, lender, and product.");
                }

                recordHistory(savedApp.getId(), null, ApplicationStatus.MEETING, "Initial creation", userId);

                return applicationMapper.toDto(savedApp);
        }

        @Override
        public ApplicationResponseDto updateApplication(UUID id, UpdateApplicationRequestDto dto, UUID orgId,
                        UUID userId, boolean isAdmin) {
                Application app = applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(id, orgId)
                                .orElseThrow(() -> new EntityNotFoundException("Application not found: " + id));
                assertVisible(app, userId, isAdmin);

                app.setLenderRemarks(dto.lenderRemarks());
                app.setLoggedAmount(dto.loggedAmount());
                app.setSanctionedAmount(dto.sanctionedAmount());
                app.setNextAction(dto.nextAction());
                app.setNextActionDate(dto.nextActionDate());
                app.setSnoozeUntil(dto.snoozeUntil());
                Lender lender = app.getLender();
                Product product = app.getProduct();
                if (dto.lenderId() != null && (lender == null || !dto.lenderId().equals(lender.getId()))) {
                        lender = lenderRepository.findByIdAndOrganizationId(dto.lenderId(), orgId)
                                        .orElseThrow(() -> new EntityNotFoundException("Lender not found"));
                }
                if (dto.productId() != null && (product == null || !dto.productId().equals(product.getId()))) {
                        product = productRepository.findByIdAndOrganizationId(dto.productId(), orgId)
                                        .orElseThrow(() -> new EntityNotFoundException("Product not found"));
                }
                if (lender != app.getLender() || product != app.getProduct()) {
                        if (lender != null && product != null && applicationRepository.existsActiveApplication(
                                        app.getDeal().getId(), lender.getId(), product.getId(), orgId)) {
                                throw new IllegalArgumentException(
                                                "This deal already has a live file with that lender for that product.");
                        }
                        app.setLender(lender);
                        app.setProduct(product);
                }
                app.setUpdatedBy(userId);

                return applicationMapper.toDto(applicationRepository.save(app));
        }

        @Override
        public ApplicationResponseDto changeStatus(UUID id, ChangeApplicationStatusRequestDto dto, UUID orgId,
                        UUID userId, boolean isAdmin) {
                Application app = applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(id, orgId)
                                .orElseThrow(() -> new EntityNotFoundException("Application not found: " + id));
                assertVisible(app, userId, isAdmin);

                ApplicationStatus currentStatus = app.getStatus();
                ApplicationStatus newStatus = dto.newStatus();

                Set<ApplicationStatus> allowed = allowedFrom(app);
                if (!allowed.contains(newStatus)) {
                        throw new IllegalArgumentException(
                                        "Invalid status transition from " + currentStatus + " to " + newStatus);
                }

                app.setHoldFromStatus(newStatus == ApplicationStatus.HOLD ? currentStatus : null);
                app.setStatus(newStatus);
                app.setStageAt(OffsetDateTime.now());
                app.setUpdatedBy(userId);
                stampMilestoneDates(app, newStatus);

                recordHistory(app.getId(), currentStatus, newStatus, dto.reason(), userId);
                if (newStatus == ApplicationStatus.DOCS) {
                        events.publishEvent(new DocsStageReachedEvent(app.getDeal().getId(), orgId));
                }

                return applicationMapper.toDto(applicationRepository.save(app));
        }

        private static final Set<ApplicationStatus> DROPPED = EnumSet.of(
                        ApplicationStatus.REJECTED, ApplicationStatus.CUSTREJ);

        private static Set<ApplicationStatus> allowedFrom(Application app) {
                if (app.getStatus() == ApplicationStatus.HOLD && app.getHoldFromStatus() != null) {
                        Set<ApplicationStatus> resume = EnumSet.copyOf(DROPPED);
                        resume.add(app.getHoldFromStatus());
                        return resume;
                }
                return ALLOWED_TRANSITIONS.getOrDefault(app.getStatus(), Collections.emptySet());
        }

        private void stampMilestoneDates(Application app, ApplicationStatus newStatus) {
                LocalDate today = LocalDate.now(clock);
                if (newStatus == ApplicationStatus.LOGIN && app.getLoginDate() == null) {
                        app.setLoginDate(today);
                }
                if (OUTCOME_STATUSES.contains(newStatus) && app.getOutcomeDate() == null) {
                        app.setOutcomeDate(today);
                }
        }

        private static final Set<ApplicationStatus> OUTCOME_STATUSES = EnumSet.of(
                        ApplicationStatus.SANCTION, ApplicationStatus.TS, ApplicationStatus.REJECTED);

        @Override
        public void deleteApplication(UUID id, UUID orgId, UUID userId, boolean isAdmin) {
                Application app = applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(id, orgId)
                                .orElseThrow(() -> new EntityNotFoundException("Application not found: " + id));
                assertVisible(app, userId, isAdmin);

                app.setDeletedAt(OffsetDateTime.now());
                app.setUpdatedBy(userId);
                applicationRepository.save(app);
        }

        @Override
        @Transactional(readOnly = true)
        public List<StageHistoryResponseDto> getStageHistory(UUID id, UUID orgId, UUID currentUserId,
                        boolean isAdmin) {
                getApplicationById(id, orgId, currentUserId, isAdmin);
                return historyRepository.findByApplicationIdOrderByChangedAtDesc(id)
                                .stream()
                                .map(applicationMapper::toHistoryDto)
                                .toList();
        }

        private void assertVisible(Application app, UUID currentUserId, boolean isAdmin) {
                if (isAdmin) {
                        return;
                }
                User assignedTo = app.getDeal().getAssignedTo();
                if (assignedTo == null || !assignedTo.getId().equals(currentUserId)) {
                        throw new AccessDeniedException("You are not assigned to this deal");
                }
        }

        private void recordHistory(UUID appId, ApplicationStatus from, ApplicationStatus to, String reason,
                        UUID userId) {
                ApplicationStageHistory history = new ApplicationStageHistory();
                history.setApplicationId(appId);
                history.setFromStatus(from);
                history.setToStatus(to);
                history.setReason(reason);
                history.setChangedBy(userId);
                historyRepository.save(history);
        }
}
