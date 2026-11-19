package com.finotero.domain.qa;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;

final class QaWorkbooks {

    private QaWorkbooks() {
    }

    static byte[] techDump(String... companyNames) throws IOException {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Tech dump");
            String[] headers = { "Name", "AMT", "FI", "Product", "Lender", "Status", "Assigned", "Referred By" };
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            for (int r = 0; r < companyNames.length; r++) {
                Row row = sheet.createRow(r + 1);
                row.createCell(0).setCellValue(companyNames[r]);
                row.createCell(1).setCellValue(3);
                row.createCell(2).setCellValue("Direct");
                row.createCell(3).setCellValue("TL");
                row.createCell(4).setCellValue("Tap Fintech");
                row.createCell(5).setCellValue("Meeting Pending");
                row.createCell(6).setCellValue("");
                row.createCell(7).setCellValue("");
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        }
    }
}
