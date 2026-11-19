package com.finotero.domain.service.drive;

import java.util.UUID;

public record DocsStageReachedEvent(UUID dealId, UUID orgId) {
}
