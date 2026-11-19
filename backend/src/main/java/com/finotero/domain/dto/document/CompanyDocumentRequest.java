package com.finotero.domain.dto.document;

import jakarta.validation.constraints.Pattern;

public record CompanyDocumentRequest(
        String status,
        String source,
        String driveFileId,
        @Pattern(regexp = "^https://\\S+$", message = "File link must start with https://") String driveFileUrl) {
}
