package com.finotero.domain.dto.lead;

import java.util.UUID;

public record ConvertLeadResponse(
        UUID companyId,
        UUID dealId,
        LeadResponse lead) {
}
