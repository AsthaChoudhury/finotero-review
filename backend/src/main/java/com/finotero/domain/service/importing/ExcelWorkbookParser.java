package com.finotero.domain.service.importing;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class ExcelWorkbookParser {

    private static final int MAX_HEADER_SCAN_ROWS = 5;
    private static final DataFormatter FORMATTER = new DataFormatter();
    private static final Pattern LENDER_SEPARATOR = Pattern.compile("[\\n/]");

    static {
        FORMATTER.setUseCachedValuesForFormulaCells(true);
    }
    private static final Pattern FIRST_NUMBER = Pattern.compile("-?\\d[\\d,]*(?:\\.\\d+)?");

    public record SheetResult(String sheetName, boolean found, int headerRowIndex, List<ParsedRow> rows) {
    }

    public List<SheetResult> parse(InputStream in, List<String> requestedSheetNames) throws IOException {
        List<SheetResult> results = new ArrayList<>();
        try (Workbook workbook = new XSSFWorkbook(in)) {
            for (String requested : requestedSheetNames) {
                Sheet sheet = findSheet(workbook, requested);
                if (sheet == null) {
                    results.add(new SheetResult(requested, false, -1, List.of()));
                    continue;
                }
                results.add(parseSheet(sheet, requested));
            }
            if (results.stream().noneMatch(SheetResult::found)) {
                results.clear();
                for (int i = 0; i < workbook.getNumberOfSheets(); i++) {
                    SheetResult sheet = parseSheet(workbook.getSheetAt(i), workbook.getSheetName(i));
                    if (sheet.headerRowIndex() >= 0) {
                        results.add(sheet);
                    }
                }
            }
        }
        return results;
    }

    private Sheet findSheet(Workbook workbook, String requestedName) {
        for (int i = 0; i < workbook.getNumberOfSheets(); i++) {
            String actual = workbook.getSheetName(i);
            if (actual.equalsIgnoreCase(requestedName) || actual.trim().equalsIgnoreCase(requestedName.trim())) {
                return workbook.getSheetAt(i);
            }
        }
        return null;
    }

    private SheetResult parseSheet(Sheet sheet, String sheetName) {
        int headerRowIndex = findBestHeaderRow(sheet);
        if (headerRowIndex < 0) {
            return new SheetResult(sheetName, true, -1, List.of());
        }
        Row headerRow = sheet.getRow(headerRowIndex);
        Map<ImportField, Integer> fieldColumns = HeaderSynonyms.mapHeaders(headerRow);
        boolean lendersInFi = !fieldColumns.containsKey(ImportField.LENDER)
                && fieldColumns.containsKey(ImportField.FI_PLAN);

        List<ParsedRow> rows = new ArrayList<>();
        int lastRow = sheet.getLastRowNum();
        for (int r = headerRowIndex + 1; r <= lastRow; r++) {
            Row row = sheet.getRow(r);
            if (row == null || isBlankRow(row)) {
                continue;
            }
            ParsedRow parsed = extractRow(sheet, headerRow, row, fieldColumns, sheetName, r);
            if (!fieldColumns.containsKey(ImportField.LOGGED_AMOUNT)) {
                parsed.loggedAmount = parsed.amountRequested;
            }
            if (!lendersInFi) {
                rows.add(parsed);
                continue;
            }
            List<String> lenders = splitLenders(parsed.fiPlanRaw);
            parsed.fiPlanRaw = null;
            if (lenders.isEmpty()) {
                rows.add(parsed);
            }
            for (String lender : lenders) {
                rows.add(parsed.withLender(lender));
            }
        }
        return new SheetResult(sheetName, true, headerRowIndex, rows);
    }

    static List<String> splitLenders(String cell) {
        List<String> lenders = new ArrayList<>();
        if (cell == null) {
            return lenders;
        }
        for (String part : LENDER_SEPARATOR.split(cell)) {
            String lender = part.trim();
            if (!lender.isEmpty() && lenders.stream().noneMatch(l -> l.equalsIgnoreCase(lender))) {
                lenders.add(lender);
            }
        }
        return lenders;
    }

    private int findBestHeaderRow(Sheet sheet) {
        int bestRow = -1;
        int bestScore = 0;
        int scanLimit = Math.min(sheet.getFirstRowNum() + MAX_HEADER_SCAN_ROWS, sheet.getLastRowNum());
        for (int r = sheet.getFirstRowNum(); r <= scanLimit; r++) {
            Row row = sheet.getRow(r);
            if (row == null) {
                continue;
            }
            int score = HeaderSynonyms.mapHeaders(row).size();
            if (score > bestScore) {
                bestScore = score;
                bestRow = r;
            }
        }
        if (bestRow >= 0 && !HeaderSynonyms.mapHeaders(sheet.getRow(bestRow)).containsKey(ImportField.COMPANY_NAME)) {
            return -1;
        }
        return bestRow;
    }

    private boolean isBlankRow(Row row) {
        for (Cell cell : row) {
            if (cell != null && !FORMATTER.formatCellValue(cell).isBlank()) {
                return false;
            }
        }
        return true;
    }

    private ParsedRow extractRow(Sheet sheet, Row headerRow, Row row, Map<ImportField, Integer> fieldColumns,
            String sheetName, int rowIndex) {
        ParsedRow parsed = new ParsedRow();
        parsed.sheetName = sheetName;
        parsed.rowNumber = rowIndex + 1;

        for (int col = headerRow.getFirstCellNum(); col < headerRow.getLastCellNum(); col++) {
            String header = text(headerRow.getCell(col));
            if (header.isBlank()) {
                continue;
            }
            parsed.rawByHeader.put(header, text(row.getCell(col)));
        }

        parsed.companyNameRaw = textAt(row, fieldColumns, ImportField.COMPANY_NAME);
        parsed.amountRequested = amountAt(row, fieldColumns, ImportField.AMOUNT_REQUESTED);
        parsed.fiPlanRaw = textAt(row, fieldColumns, ImportField.FI_PLAN);
        parsed.loginDate = dateAt(row, fieldColumns, ImportField.LOGIN_DATE);
        parsed.productRaw = textAt(row, fieldColumns, ImportField.PRODUCT);
        parsed.lenderRaw = textAt(row, fieldColumns, ImportField.LENDER);
        parsed.statusRaw = textAt(row, fieldColumns, ImportField.STATUS);
        parsed.decisionDate = dateAt(row, fieldColumns, ImportField.DECISION_DATE);
        parsed.renewalDate = dateAt(row, fieldColumns, ImportField.RENEWAL_DATE);
        parsed.renewalStatus = textAt(row, fieldColumns, ImportField.RENEWAL_STATUS);
        parsed.loggedAmount = amountAt(row, fieldColumns, ImportField.LOGGED_AMOUNT);
        parsed.sanctionedAmount = amountAt(row, fieldColumns, ImportField.SANCTIONED_AMOUNT);
        parsed.disbursedAmount = amountAt(row, fieldColumns, ImportField.DISBURSED_AMOUNT);
        parsed.nextAction = textAt(row, fieldColumns, ImportField.NEXT_ACTION);
        parsed.nextActionDate = dateAt(row, fieldColumns, ImportField.NEXT_ACTION_DATE);
        parsed.remarks = textAt(row, fieldColumns, ImportField.REMARKS);
        parsed.remarksLender = textAt(row, fieldColumns, ImportField.REMARKS_LENDER);
        parsed.mandateStatusRaw = textAt(row, fieldColumns, ImportField.MANDATE_STATUS);
        parsed.mandateFeePct = amountAt(row, fieldColumns, ImportField.MANDATE_FEE_PCT);
        parsed.assignedRaw = textAt(row, fieldColumns, ImportField.ASSIGNED);
        parsed.referredByRaw = textAt(row, fieldColumns, ImportField.REFERRED_BY);

        return parsed;
    }

    private String textAt(Row row, Map<ImportField, Integer> fieldColumns, ImportField field) {
        Integer col = fieldColumns.get(field);
        if (col == null) {
            return null;
        }
        String value = text(row.getCell(col));
        return value.isBlank() ? null : value;
    }

    private BigDecimal amountAt(Row row, Map<ImportField, Integer> fieldColumns, ImportField field) {
        Integer col = fieldColumns.get(field);
        if (col == null) {
            return null;
        }
        return parseAmount(row.getCell(col));
    }

    private LocalDate dateAt(Row row, Map<ImportField, Integer> fieldColumns, ImportField field) {
        Integer col = fieldColumns.get(field);
        if (col == null) {
            return null;
        }
        return parseDate(row.getCell(col));
    }

    private String text(Cell cell) {
        if (cell == null) {
            return "";
        }
        return FORMATTER.formatCellValue(cell).trim();
    }

    private CellType valueType(Cell cell) {
        return cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
    }

    private BigDecimal parseAmount(Cell cell) {
        if (cell == null) {
            return null;
        }
        if (valueType(cell) == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue());
        }
        String raw = text(cell);
        if (raw.isBlank()) {
            return null;
        }
        Matcher m = FIRST_NUMBER.matcher(raw);
        if (m.find()) {
            try {
                return new BigDecimal(m.group().replace(",", ""));
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private LocalDate parseDate(Cell cell) {
        if (cell == null) {
            return null;
        }
        if (valueType(cell) == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
            return cell.getLocalDateTimeCellValue().toLocalDate();
        }
        String raw = text(cell);
        if (raw.isBlank()) {
            return null;
        }
        return DateTextParser.tryParse(raw);
    }
}
