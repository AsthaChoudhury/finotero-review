package com.finotero.domain.dto.settings;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.util.UUID;

public record WorkspaceSettingsRequest(
        UUID defaultProductId,
        @NotNull @Min(value = 1, message = "Push window is 1-90 days") @Max(value = 90, message = "Push window is 1-90 days") Integer remPushDays,
        @NotNull @Pattern(regexp = "now|3d|1w|all", message = "Invalid default window") String remDefaultWin) {
}
