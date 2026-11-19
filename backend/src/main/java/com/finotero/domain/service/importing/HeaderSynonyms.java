package com.finotero.domain.service.importing;

import org.apache.poi.ss.usermodel.Row;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

public final class HeaderSynonyms {

    private HeaderSynonyms() {
    }

    private static final Map<ImportField, List<String>> SYNONYMS = new EnumMap<>(ImportField.class);

    static {
        SYNONYMS.put(ImportField.COMPANY_NAME, List.of("name", "customer", "customer name", "company", "company name"));
        SYNONYMS.put(ImportField.AMOUNT_REQUESTED, List.of("amt", "amount", "requested amount", "requested amt"));
        SYNONYMS.put(ImportField.FI_PLAN, List.of("fi", "fi plan", "plan"));
        SYNONYMS.put(ImportField.LOGIN_DATE, List.of("login date", "login"));
        SYNONYMS.put(ImportField.PRODUCT, List.of("product"));
        SYNONYMS.put(ImportField.LENDER, List.of("lender", "lender name"));
        SYNONYMS.put(ImportField.STATUS, List.of("status", "lender status"));
        SYNONYMS.put(ImportField.DECISION_DATE,
                List.of("sanction/rejected date", "sanction rejected date", "decision date"));
        SYNONYMS.put(ImportField.RENEWAL_DATE, List.of("renewal date"));
        SYNONYMS.put(ImportField.RENEWAL_STATUS, List.of("renewal status"));
        SYNONYMS.put(ImportField.LOGGED_AMOUNT, List.of("logged amt", "logged amount", "amount"));
        SYNONYMS.put(ImportField.SANCTIONED_AMOUNT, List.of("sanctioned amt", "sanctioned amount"));
        SYNONYMS.put(ImportField.DISBURSED_AMOUNT, List.of("disbursed amt", "disbursed amount"));
        SYNONYMS.put(ImportField.NEXT_ACTION, List.of("next action"));
        SYNONYMS.put(ImportField.NEXT_ACTION_DATE,
                List.of("next action date", "next follow-up date", "next followup date"));
        SYNONYMS.put(ImportField.REMARKS, List.of("remarks"));
        SYNONYMS.put(ImportField.REMARKS_LENDER, List.of("remarks-lender", "remarks lender"));
        SYNONYMS.put(ImportField.MANDATE_STATUS, List.of("mandate status"));
        SYNONYMS.put(ImportField.MANDATE_FEE_PCT, List.of("mandate fee %", "mandate fee"));
        SYNONYMS.put(ImportField.ASSIGNED, List.of("assigned", "assigned to"));
        SYNONYMS.put(ImportField.REFERRED_BY, List.of("referred by", "referral", "referrer"));
    }

    public static Map<ImportField, Integer> mapHeaders(Row headerRow) {
        Map<ImportField, Integer> result = new EnumMap<>(ImportField.class);
        if (headerRow == null) {
            return result;
        }
        for (int col = headerRow.getFirstCellNum(); col < headerRow.getLastCellNum(); col++) {
            String header = normalize(cellText(headerRow, col));
            if (header.isEmpty()) {
                continue;
            }
            for (ImportField field : ImportField.values()) {
                if (result.containsKey(field)) {
                    continue;
                }
                if (SYNONYMS.getOrDefault(field, List.of()).contains(header)) {
                    result.put(field, col);
                    break;
                }
            }
        }
        return result;
    }

    static String normalize(String s) {
        return s == null ? "" : s.trim().toLowerCase().replaceAll("\\s+", " ");
    }

    private static String cellText(Row row, int col) {
        var cell = row.getCell(col);
        return cell == null ? "" : cell.toString();
    }
}
