package com.finotero.domain.service.impl;

import com.finotero.domain.dto.importing.ImportBatchResponse;
import com.finotero.domain.dto.importing.ImportCommitResponse;
import com.finotero.domain.dto.importing.ImportRowResponse;
import com.finotero.domain.entity.Application;
import com.finotero.domain.entity.Organization;
import com.finotero.domain.entity.User;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.ImportRowStatus;
import com.finotero.domain.enums.LeadStage;
import com.finotero.domain.enums.UserRole;
import com.finotero.domain.repository.*;
import com.finotero.domain.service.ImportService;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Transactional
class ImportServiceImplIntegrationTest {

    @Autowired
    private ImportService importService;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private CompanyRepository companyRepository;
    @Autowired
    private DealRepository dealRepository;
    @Autowired
    private ApplicationRepository applicationRepository;
    @Autowired
    private LenderAliasRepository lenderAliasRepository;
    @Autowired
    private LeadRepository leadRepository;

    @Test
    void previewThenCommit_createsCompaniesDealsApplications() throws Exception {
        Organization org = new Organization();
        org.setName("Import Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);

        User admin = new User();
        admin.setOrganization(org);
        admin.setName("Import Tester");
        admin.setEmail("import-tester-" + UUID.randomUUID() + "@finotero.com");
        admin.setPasswordHash("x");
        admin.setRole(UserRole.ADMIN);
        admin.setMustChangePassword(false);
        admin = userRepository.save(admin);

        byte[] workbook = buildWorkbook();

        ImportBatchResponse batch = importService.preview(org.getId(), admin.getId(), "test.xlsx",
                new ByteArrayInputStream(workbook));

        assertThat(batch.totalRows()).isEqualTo(3);
        assertThat(batch.readyRows()).isEqualTo(2);
        assertThat(batch.reviewRows()).isEqualTo(1);

        List<ImportRowResponse> reviewRows = importService.listRows(batch.id(), org.getId(),
                ImportRowStatus.NEEDS_REVIEW);
        assertThat(reviewRows).hasSize(1);
        assertThat(reviewRows.get(0).statusRaw()).isEqualTo("Yet to send");

        ImportCommitResponse result = importService.commit(batch.id(), org.getId(), admin.getId());

        assertThat(result.companiesCreated()).isEqualTo(2);
        assertThat(result.dealsCreated()).isEqualTo(2);
        assertThat(result.applicationsCreated()).isEqualTo(3);
        assertThat(result.lendersCreated()).isEqualTo(1);
        assertThat(result.rowsSkipped()).isZero();

        assertThat(companyRepository.findAllByOrganizationId(org.getId())).hasSize(2);
        assertThat(dealRepository.findAllByOrganizationId(org.getId())).hasSize(2);
        assertThat(lenderAliasRepository.findAllByOrganizationId(org.getId())).hasSize(1);

        var zenithDeal = dealRepository.findAllByOrganizationId(org.getId()).stream()
                .filter(d -> d.getCompany().getName().equals("Zenith Foods Pvt Ltd"))
                .findFirst().orElseThrow();
        List<Application> zenithApps = applicationRepository.findAllByOrganizationIdAndDeletedAtIsNull(org.getId(),
                        Pageable.unpaged())
                .stream().filter(a -> a.getDeal().getId().equals(zenithDeal.getId())).toList();
        assertThat(zenithApps).hasSize(2);
        assertThat(zenithApps).extracting(Application::getStatus)
                .containsExactlyInAnyOrder(ApplicationStatus.MEETING, ApplicationStatus.MEETING);

        var brightDeal = dealRepository.findAllByOrganizationId(org.getId()).stream()
                .filter(d -> d.getCompany().getName().equals("Bright Agro LLP"))
                .findFirst().orElseThrow();
        Application brightApp = applicationRepository.findAllByOrganizationIdAndDeletedAtIsNull(org.getId(),
                        Pageable.unpaged())
                .stream().filter(a -> a.getDeal().getId().equals(brightDeal.getId())).findFirst().orElseThrow();
        assertThat(brightApp.getLender()).isNull();
        assertThat(brightApp.getStatus()).isEqualTo(ApplicationStatus.DOCS);
    }

    @Test
    void preview_readsAnySheetWithAHeader_whenTheUsualTabsAreMissing() throws Exception {
        Organization org = new Organization();
        org.setName("Import Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        User admin = new User();
        admin.setOrganization(org);
        admin.setName("Import Tester");
        admin.setEmail("import-tester-" + UUID.randomUUID() + "@finotero.com");
        admin.setPasswordHash("x");
        admin.setRole(UserRole.ADMIN);
        admin.setMustChangePassword(false);
        admin = userRepository.save(admin);

        byte[] workbook;
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet notes = wb.createSheet("Notes");
            notes.createRow(0).createCell(0).setCellValue("Pipeline as of September");
            Sheet sheet = wb.createSheet("Sheet1");
            Row header = sheet.createRow(0);
            String[] headers = { "Name", "AMT", "FI", "Product", "Lender", "Status", "Assigned", "Referred By" };
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            writeRow(sheet, 1, "Zenith Foods Pvt Ltd", 3, "Direct", "TL", "Tap Fintech", "Meeting Pending", "", "");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            workbook = out.toByteArray();
        }

        ImportBatchResponse batch = importService.preview(org.getId(), admin.getId(), "book.xlsx",
                new ByteArrayInputStream(workbook));
        assertThat(batch.totalRows()).isEqualTo(1);
    }

    @Test
    void aug26_readsLendersFromFi_andIgnoresOtherSheets() throws Exception {
        Organization org = new Organization();
        org.setName("Import Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        User admin = new User();
        admin.setOrganization(org);
        admin.setName("Import Tester");
        admin.setEmail("import-tester-" + UUID.randomUUID() + "@finotero.com");
        admin.setPasswordHash("x");
        admin.setRole(UserRole.ADMIN);
        admin.setMustChangePassword(false);
        admin = userRepository.save(admin);

        byte[] workbook;
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet old = wb.createSheet("Tech dump");
            String[] oldHeaders = { "Name", "AMT", "FI", "Product", "Lender", "Status", "Assigned", "Referred By" };
            Row oldHeader = old.createRow(0);
            for (int i = 0; i < oldHeaders.length; i++) {
                oldHeader.createCell(i).setCellValue(oldHeaders[i]);
            }
            writeRow(old, 1, "Old Dump Co", 3, "Direct", "TL", "Tap Fintech", "Meeting Pending", "", "");

            Sheet sheet = wb.createSheet("Aug26");
            String[] headers = { "Customer", "Assigned", "Mandate Status", "FI", "Amount", "Product", "Lender status",
                    "Remarks", "Sanction/Rejected Date", "Renewal Date" };
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            Row first = sheet.createRow(1);
            first.createCell(0).setCellValue("Manufyx");
            first.createCell(2).setCellValue("Yes");
            first.createCell(3).setCellValue("LHC\nCapup\n");
            first.createCell(4).setCellValue(0.5);
            first.createCell(5).setCellValue("PID");
            first.createCell(6).setCellValue("Lender Feedback awaited");
            first.createCell(7).setCellValue("12/10: Case shared");
            first.createCell(8).setCellValue("25/8/2026");
            first.createCell(9).setCellFormula("I2+365");
            Row second = sheet.createRow(2);
            second.createCell(0).setCellValue("Manufyx");
            second.createCell(3).setCellValue("LHC -enhancement");
            second.createCell(4).setCellValue(0.5);
            second.createCell(6).setCellValue("Docs Pending");
            second.createCell(7).setCellValue("Docs asked");
            Row leftover = sheet.createRow(3);
            leftover.createCell(0).setCellValue("Manufyx");
            leftover.createCell(9).setCellFormula("I4+365");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            workbook = out.toByteArray();
        }

        ImportBatchResponse batch = importService.preview(org.getId(), admin.getId(), "aug.xlsx",
                new ByteArrayInputStream(workbook));
        assertThat(batch.totalRows()).isEqualTo(4);
        assertThat(batch.errorRows()).isEqualTo(1);

        ImportCommitResponse result = importService.commit(batch.id(), org.getId(), admin.getId());
        assertThat(result.companiesCreated()).isEqualTo(1);
        assertThat(result.dealsCreated()).isEqualTo(1);
        assertThat(result.applicationsCreated()).isEqualTo(3);
        assertThat(result.lendersCreated()).isEqualTo(2);
        assertThat(result.leadsCreated()).isEqualTo(1);
        assertThat(result.rowsSkipped()).isEqualTo(1);

        var deal = dealRepository.findAllByOrganizationId(org.getId()).get(0);
        assertThat(deal.getCompany().getName()).isEqualTo("Manufyx");
        assertThat(deal.getMandateStatus()).isEqualTo("signed");
        assertThat(deal.getRemarks()).isEqualTo("12/10: Case shared\nDocs asked");

        var lead = leadRepository.findAllByOrganizationId(org.getId()).get(0);
        assertThat(lead.getCompanyName()).isEqualTo("Manufyx");
        assertThat(lead.getStage()).isEqualTo(LeadStage.CONVERTED);
        assertThat(lead.getConvertedDeal().getId()).isEqualTo(deal.getId());
        assertThat(lead.getProduct().getCode()).isEqualTo("PID");

        List<Application> apps = applicationRepository.findAllByOrganizationIdAndDeletedAtIsNull(org.getId(),
                Pageable.unpaged()).getContent();
        assertThat(apps).extracting(a -> a.getLender().getName())
                .containsExactlyInAnyOrder("LHC", "Capup", "LHC");
        assertThat(apps).extracting(Application::getStatus)
                .containsExactlyInAnyOrder(ApplicationStatus.FEEDBACK, ApplicationStatus.FEEDBACK,
                        ApplicationStatus.DOCS);
        assertThat(apps).allSatisfy(a -> assertThat(a.getLoggedAmount()).isEqualByComparingTo("0.5"));
        assertThat(apps).filteredOn(a -> a.getStatus() == ApplicationStatus.FEEDBACK)
                .allSatisfy(a -> assertThat(a.getStageAt().toLocalDate()).isEqualTo(LocalDate.of(2026, 8, 25)));

        ImportBatchResponse again = importService.preview(org.getId(), admin.getId(), "aug.xlsx",
                new ByteArrayInputStream(workbook));
        assertThat(importService.commit(again.id(), org.getId(), admin.getId()).leadsCreated()).isZero();
    }

    @Test
    void commit_keepsLendersWithTheSameBrandApart_butJoinsTheSameLenderWrittenTwoWays() throws Exception {
        Organization org = new Organization();
        org.setName("Import Test Org " + UUID.randomUUID());
        org = organizationRepository.save(org);
        User admin = new User();
        admin.setOrganization(org);
        admin.setName("Import Tester");
        admin.setEmail("import-tester-" + UUID.randomUUID() + "@finotero.com");
        admin.setPasswordHash("x");
        admin.setRole(UserRole.ADMIN);
        admin.setMustChangePassword(false);
        admin = userRepository.save(admin);

        byte[] workbook;
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Tech dump");
            String[] headers = { "Name", "AMT", "FI", "Product", "Lender", "Status", "Assigned", "Referred By" };
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            writeRow(sheet, 1, "Alpha Textiles", 2, "Direct", "TL", "Axis Bank", "Meeting Pending", "", "");
            writeRow(sheet, 2, "Beta Foods", 2, "Direct", "TL", "Axis Finance", "Meeting Pending", "", "");
            writeRow(sheet, 3, "Gamma Steel", 2, "Direct", "TL", "HDFC Bank", "Meeting Pending", "", "");
            writeRow(sheet, 4, "Delta Pharma", 2, "Direct", "TL", "HDFC", "Meeting Pending", "", "");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            workbook = out.toByteArray();
        }

        ImportBatchResponse batch = importService.preview(org.getId(), admin.getId(), "lenders.xlsx",
                new ByteArrayInputStream(workbook));
        ImportCommitResponse result = importService.commit(batch.id(), org.getId(), admin.getId());

        assertThat(result.lendersCreated()).isEqualTo(3);
        java.util.Map<String, String> lenderByCompany = applicationRepository
                .findAllByOrganizationIdAndDeletedAtIsNull(org.getId(), Pageable.unpaged()).stream()
                .collect(java.util.stream.Collectors.toMap(a -> a.getDeal().getCompany().getName(),
                        a -> a.getLender().getName()));
        assertThat(lenderByCompany).containsEntry("Alpha Textiles", "Axis Bank")
                .containsEntry("Beta Foods", "Axis Finance")
                .containsEntry("Gamma Steel", "HDFC Bank")
                .containsEntry("Delta Pharma", "HDFC Bank");
    }

    private byte[] buildWorkbook() throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Tech dump");
            String[] headers = { "Name", "AMT", "FI", "Product", "Lender", "Status", "Assigned", "Referred By" };
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }

            writeRow(sheet, 1, "Zenith Foods Pvt Ltd", 3, "Direct", "TL", "Tap Fintech", "Meeting Pending", "",
                    "Ankit-air8");
            writeRow(sheet, 2, "Zenith Foods Pvt Ltd", 3, "Direct", "WCDL", "Tap Fintech", "Yet to send", "", "");
            writeRow(sheet, 3, "Bright Agro LLP", 2, "Leasing", "Leasing", "-", "Docs Pending", "", "");

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        }
    }

    private void writeRow(Sheet sheet, int rowNum, String name, double amt, String fi, String product,
            String lender, String status, String assigned, String referredBy) {
        Row row = sheet.createRow(rowNum);
        row.createCell(0).setCellValue(name);
        row.createCell(1).setCellValue(amt);
        row.createCell(2).setCellValue(fi);
        row.createCell(3).setCellValue(product);
        row.createCell(4).setCellValue(lender);
        row.createCell(5).setCellValue(status);
        row.createCell(6).setCellValue(assigned);
        row.createCell(7).setCellValue(referredBy);
    }
}
