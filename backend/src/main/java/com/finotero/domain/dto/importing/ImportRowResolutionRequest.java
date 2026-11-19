package com.finotero.domain.dto.importing;

import java.util.UUID;

public record ImportRowResolutionRequest(
        UUID companyId,
        UUID lenderId,
        UUID productId,
        UUID assignedUserId,
        String mappedStatus,
        Boolean skip) {
}
