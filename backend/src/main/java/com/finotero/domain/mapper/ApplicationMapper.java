package com.finotero.domain.mapper;

import com.finotero.domain.dto.application.ApplicationResponseDto;
import com.finotero.domain.dto.application.StageHistoryResponseDto;
import com.finotero.domain.entity.Application;
import com.finotero.domain.entity.ApplicationStageHistory;
import org.springframework.stereotype.Component;

@Component
public class ApplicationMapper {

    public ApplicationResponseDto toDto(Application app) {
        return new ApplicationResponseDto(
                app.getId(),
                app.getDeal().getId(),
                app.getDeal().getCompany().getId(),
                app.getDeal().getCompany().getName(),
                app.getLender() != null ? app.getLender().getId() : null,
                app.getLender() != null ? app.getLender().getName() : null,
                app.getProduct() != null ? app.getProduct().getId() : null,
                app.getProduct() != null ? app.getProduct().getName() : null,
                app.getStatus(),
                app.getStageAt(),
                app.getLoginDate(),
                app.getLoggedAmount(),
                app.getSanctionedAmount(),
                app.getOutcomeDate(),
                app.getLenderRemarks(),
                app.getNextAction(),
                app.getNextActionDate(),
                app.getSnoozeUntil(),
                app.getCreatedAt(),
                app.getUpdatedAt(),
                app.getHoldFromStatus());
    }

    public StageHistoryResponseDto toHistoryDto(ApplicationStageHistory history) {
        return new StageHistoryResponseDto(
                history.getId(),
                history.getApplicationId(),
                history.getFromStatus(),
                history.getToStatus(),
                history.getReason(),
                history.getChangedBy(),
                history.getChangedAt());
    }
}
