package com.finotero.domain.dto.meeting;

import java.time.OffsetDateTime;
import java.util.UUID;

public record MeetingResponse(
        UUID id,
        String kind,
        String title,
        String note,
        String link,
        OffsetDateTime meetingAt,
        UUID dealId,
        UUID companyId,
        String companyName,
        UUID lenderId,
        String lenderName,
        UUID createdById,
        OffsetDateTime createdAt) {
}
