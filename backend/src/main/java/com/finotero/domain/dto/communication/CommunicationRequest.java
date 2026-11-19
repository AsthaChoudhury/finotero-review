package com.finotero.domain.dto.communication;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record CommunicationRequest(
        @NotBlank @Pattern(regexp = "whatsapp|email", message = "Invalid channel") String channel,
        @NotBlank @Pattern(regexp = "docs|status|nudge|file_to_lender|lender_status|mandate|mandate_forward|other",
                message = "Invalid kind") String kind,
        UUID companyId,
        UUID dealId,
        UUID applicationId,
        UUID lenderId,
        @Size(max = 2000) String recipient,
        @Size(max = 500) String subject,
        @NotBlank @Size(max = 20000) String body) {
}
