package com.finotero.domain.service.importing;

import com.finotero.domain.enums.ApplicationStatus;

import java.util.Map;

public final class StatusMapper {

    private StatusMapper() {
    }

    public enum Confidence {
        CONFIDENT, APPROXIMATE
    }

    public record Mapping(ApplicationStatus status, Confidence confidence) {
    }

    private static final Map<String, Mapping> MAP = Map.ofEntries(
            Map.entry("meeting pending", new Mapping(ApplicationStatus.MEETING, Confidence.CONFIDENT)),
            Map.entry("mandate sign", new Mapping(ApplicationStatus.MANDATE, Confidence.CONFIDENT)),
            Map.entry("docs pending", new Mapping(ApplicationStatus.DOCS, Confidence.CONFIDENT)),
            Map.entry("login", new Mapping(ApplicationStatus.LOGIN, Confidence.CONFIDENT)),
            Map.entry("lender feedback awaited", new Mapping(ApplicationStatus.FEEDBACK, Confidence.CONFIDENT)),
            Map.entry("queries revert pending", new Mapping(ApplicationStatus.QUERIES, Confidence.CONFIDENT)),
            Map.entry("pd call", new Mapping(ApplicationStatus.PD, Confidence.CONFIDENT)),
            Map.entry("legal vet", new Mapping(ApplicationStatus.LEGAL, Confidence.CONFIDENT)),
            Map.entry("sanction awaited", new Mapping(ApplicationStatus.SANCTION, Confidence.CONFIDENT)),
            Map.entry("ts acceptance pending", new Mapping(ApplicationStatus.TS, Confidence.CONFIDENT)),
            Map.entry("disbursement pending", new Mapping(ApplicationStatus.DISBPEND, Confidence.CONFIDENT)),
            Map.entry("disbursed", new Mapping(ApplicationStatus.DISBURSED, Confidence.CONFIDENT)),
            Map.entry("hold", new Mapping(ApplicationStatus.HOLD, Confidence.CONFIDENT)),
            Map.entry("rejected", new Mapping(ApplicationStatus.REJECTED, Confidence.CONFIDENT)),
            Map.entry("customer rejected", new Mapping(ApplicationStatus.CUSTREJ, Confidence.CONFIDENT)),

            Map.entry("yet to send", new Mapping(ApplicationStatus.MEETING, Confidence.APPROXIMATE)),
            Map.entry("credit committee", new Mapping(ApplicationStatus.LEGAL, Confidence.APPROXIMATE)),
            Map.entry("partial disbursement", new Mapping(ApplicationStatus.DISBPEND, Confidence.APPROXIMATE)),
            Map.entry("disb enhance", new Mapping(ApplicationStatus.DISBURSED, Confidence.APPROXIMATE)),
            Map.entry("no connect/response lead", new Mapping(ApplicationStatus.HOLD, Confidence.APPROXIMATE)));

    public static Mapping lookup(String raw) {
        if (raw == null) {
            return null;
        }
        return MAP.get(HeaderSynonyms.normalize(raw));
    }
}
