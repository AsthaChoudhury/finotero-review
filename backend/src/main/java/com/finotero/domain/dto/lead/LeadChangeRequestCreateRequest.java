package com.finotero.domain.dto.lead;

import java.time.OffsetDateTime;

public record LeadChangeRequestCreateRequest(
        String stage,
        String note,
        OffsetDateTime nextAt,
        String reason) {
}
