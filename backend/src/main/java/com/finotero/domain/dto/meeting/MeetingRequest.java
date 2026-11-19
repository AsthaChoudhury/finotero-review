package com.finotero.domain.dto.meeting;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.OffsetDateTime;
import java.util.UUID;

public record MeetingRequest(
        @NotBlank(message = "Title is required") String title,
        @NotNull(message = "Date and time are required") OffsetDateTime meetingAt,
        @Pattern(regexp = "meeting|call|visit|task", message = "Invalid kind") String kind,
        String note,
        String link,
        UUID dealId,
        UUID lenderId) {
}
