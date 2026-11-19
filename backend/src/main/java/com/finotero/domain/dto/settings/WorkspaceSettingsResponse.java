package com.finotero.domain.dto.settings;

import java.time.OffsetDateTime;
import java.util.UUID;

public record WorkspaceSettingsResponse(
        UUID defaultProductId,
        Integer remPushDays,
        String remDefaultWin,
        OffsetDateTime updatedAt) {
}
