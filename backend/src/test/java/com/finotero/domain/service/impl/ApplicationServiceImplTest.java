package com.finotero.domain.service.impl;

import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.application.CreateApplicationRequestDto;
import com.finotero.domain.entity.Application;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.Lender;
import com.finotero.domain.entity.Product;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.mapper.ApplicationMapper;
import com.finotero.domain.repository.*;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ApplicationServiceImplTest {

        @Mock
        private ApplicationRepository applicationRepository;
        @Mock
        private ApplicationStageHistoryRepository historyRepository;
        @Mock
        private DealRepository dealRepository;
        @Mock
        private LenderRepository lenderRepository;
        @Mock
        private ProductRepository productRepository;
        @Mock
        private ApplicationMapper applicationMapper;

        private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-09-28T20:00:00Z"), ZoneId.of("Asia/Kolkata"));
        private static final LocalDate TODAY = LocalDate.of(2026, 9, 29);

        private ApplicationServiceImpl applicationService;

        private UUID orgId;
        private UUID userId;
        private UUID dealId;
        private UUID lenderId;
        private UUID productId;

        @BeforeEach
        void setUp() {
                orgId = UUID.randomUUID();
                userId = UUID.randomUUID();
                dealId = UUID.randomUUID();
                lenderId = UUID.randomUUID();
                productId = UUID.randomUUID();
                applicationService = new ApplicationServiceImpl(applicationRepository, historyRepository,
                                dealRepository, lenderRepository, productRepository, applicationMapper, CLOCK, event -> {
                                });
        }

        @Test
        @DisplayName("Create Application - Success")
        void createApplication_Success() {
                UUID appId = UUID.randomUUID();

                CreateApplicationRequestDto dto = new CreateApplicationRequestDto(
                                dealId, lenderId, productId, new BigDecimal("50000.00"), "Remarks", "Call client",
                                LocalDate.now().plusDays(2));

                Deal deal = new Deal();
                deal.setId(dealId);

                Lender lender = new Lender();
                lender.setId(lenderId);

                Product product = new Product();
                product.setId(productId);

                Application savedApp = new Application();
                savedApp.setId(appId);
                savedApp.setStatus(ApplicationStatus.MEETING);

                ApplicationResponseDto expectedResponse = new ApplicationResponseDto(
                                appId, dealId, UUID.randomUUID(), "Acme Corp", lenderId, "Bank A", productId, "Home Loan",
                                ApplicationStatus.MEETING, null, null, new BigDecimal("50000.00"), null, null,
                                "Remarks", "Call client", LocalDate.now().plusDays(2), null, null, null, null);

                when(dealRepository.findByIdAndOrganizationId(dealId, orgId)).thenReturn(Optional.of(deal));
                when(lenderRepository.findByIdAndOrganizationId(lenderId, orgId)).thenReturn(Optional.of(lender));
                when(productRepository.findByIdAndOrganizationId(productId, orgId)).thenReturn(Optional.of(product));
                when(applicationRepository.existsActiveApplication(dealId, lenderId, productId, orgId))
                                .thenReturn(false);
                when(applicationRepository.saveAndFlush(any(Application.class))).thenReturn(savedApp);
                when(applicationMapper.toDto(savedApp)).thenReturn(expectedResponse);

                ApplicationResponseDto result = applicationService.createApplication(dto, orgId, userId, true);

                assertThat(result).isNotNull();
                assertThat(result.id()).isEqualTo(appId);
                assertThat(result.status()).isEqualTo(ApplicationStatus.MEETING);
                verify(historyRepository, times(1)).save(any());
        }

        @Test
        @DisplayName("Change Status - Valid Transition (MEETING -> MANDATE)")
        void changeStatus_ValidTransition() {
                Application app = new Application();
                app.setId(UUID.randomUUID());
                app.setStatus(ApplicationStatus.MEETING);
                app.setDeal(adminAssignedDeal());

                ChangeApplicationStatusRequestDto dto = new ChangeApplicationStatusRequestDto(ApplicationStatus.MANDATE,
                                "Client agreed");

                ApplicationResponseDto expectedResponse = new ApplicationResponseDto(
                                UUID.randomUUID(), dealId, UUID.randomUUID(), "Acme Corp", lenderId, "Bank A", productId,
                                "Home Loan", ApplicationStatus.MANDATE, null, null, null, null, null, null, null, null,
                                null, null, null, null);

                when(applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(app.getId(), orgId))
                                .thenReturn(Optional.of(app));
                when(applicationRepository.save(app)).thenReturn(app);
                when(applicationMapper.toDto(app)).thenReturn(expectedResponse);

                ApplicationResponseDto result = applicationService.changeStatus(app.getId(), dto, orgId, userId, true);

                assertThat(result.status()).isEqualTo(ApplicationStatus.MANDATE);
                verify(historyRepository, times(1)).save(any());
        }

        @Test
        @DisplayName("Change Status - Invalid Transition throws IllegalArgumentException")
        void changeStatus_InvalidTransition_ThrowsException() {
                Application app = new Application();
                app.setId(UUID.randomUUID());
                app.setStatus(ApplicationStatus.MEETING);
                app.setDeal(adminAssignedDeal());

                ChangeApplicationStatusRequestDto dto = new ChangeApplicationStatusRequestDto(
                                ApplicationStatus.DISBURSED,
                                "Invalid step");

                when(applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(app.getId(), orgId))
                                .thenReturn(Optional.of(app));

                assertThatThrownBy(() -> applicationService.changeStatus(app.getId(), dto, orgId, userId, true))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("Invalid status transition from MEETING to DISBURSED");
        }

        private Application moveTo(ApplicationStatus from, ApplicationStatus to, LocalDate login, LocalDate outcome) {
                Application app = new Application();
                app.setId(UUID.randomUUID());
                app.setStatus(from);
                app.setDeal(adminAssignedDeal());
                app.setLoginDate(login);
                app.setOutcomeDate(outcome);
                when(applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(app.getId(), orgId))
                                .thenReturn(Optional.of(app));
                when(applicationRepository.save(app)).thenReturn(app);
                applicationService.changeStatus(app.getId(), new ChangeApplicationStatusRequestDto(to, null), orgId,
                                userId, true);
                return app;
        }

        @Test
        @DisplayName("Change Status - moving to LOGIN records today's login date in the business zone")
        void changeStatus_Login_StampsLoginDate() {
                Application app = moveTo(ApplicationStatus.DOCS, ApplicationStatus.LOGIN, null, null);
                assertThat(app.getLoginDate()).isEqualTo(TODAY);
                assertThat(app.getOutcomeDate()).isNull();
        }

        @Test
        @DisplayName("Change Status - an existing login date is kept")
        void changeStatus_Login_KeepsExistingLoginDate() {
                LocalDate imported = LocalDate.of(2026, 8, 1);
                Application app = moveTo(ApplicationStatus.HOLD, ApplicationStatus.LOGIN, imported, null);
                assertThat(app.getLoginDate()).isEqualTo(imported);
        }

        @Test
        @DisplayName("Change Status - SANCTION, TS and REJECTED record the outcome date once")
        void changeStatus_Outcome_StampsOutcomeDate() {
                assertThat(moveTo(ApplicationStatus.PD, ApplicationStatus.SANCTION, null, null).getOutcomeDate())
                                .isEqualTo(TODAY);
                assertThat(moveTo(ApplicationStatus.LOGIN, ApplicationStatus.REJECTED, null, null).getOutcomeDate())
                                .isEqualTo(TODAY);
                LocalDate sanctioned = LocalDate.of(2026, 9, 10);
                assertThat(moveTo(ApplicationStatus.SANCTION, ApplicationStatus.TS, null, sanctioned).getOutcomeDate())
                                .isEqualTo(sanctioned);
        }

        @Test
        @DisplayName("Change Status - other stages leave both dates alone")
        void changeStatus_OtherStages_NoDates() {
                Application app = moveTo(ApplicationStatus.LOGIN, ApplicationStatus.FEEDBACK, null, null);
                assertThat(app.getLoginDate()).isNull();
                assertThat(app.getOutcomeDate()).isNull();
        }

        @Test
        @DisplayName("Get Application By ID - Not Found throws EntityNotFoundException")
        void getApplicationById_NotFound_ThrowsException() {
                UUID missingAppId = UUID.randomUUID();

                when(applicationRepository.findByIdAndOrganizationIdAndDeletedAtIsNull(missingAppId, orgId))
                                .thenReturn(Optional.empty());

                assertThatThrownBy(() -> applicationService.getApplicationById(missingAppId, orgId, userId, true))
                                .isInstanceOf(EntityNotFoundException.class)
                                .hasMessageContaining("Application not found: " + missingAppId);
        }

        private Deal adminAssignedDeal() {
                return new Deal();
        }
}
