package com.finotero.domain.service.drive;

import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.CompanyDocument;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.DealDriveFolder;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.entity.Product;
import com.finotero.domain.enums.DocumentSource;
import com.finotero.domain.enums.DocumentStatus;
import com.finotero.domain.repository.CompanyDocumentRepository;
import com.finotero.domain.repository.DealDriveFolderRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.service.drive.GoogleDriveClient.DriveFile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DealDriveServiceTest {

    @Mock GoogleDriveClient drive;
    @Mock DealRepository dealRepository;
    @Mock DealDriveFolderRepository folderRepository;
    @Mock DocChecklistItemRepository checklistItemRepository;
    @Mock CompanyDocumentRepository companyDocumentRepository;

    DealDriveService service;
    Company company;
    DocChecklistItem item;
    DealDriveFolder folder;

    @BeforeEach
    void setUp() {
        service = new DealDriveService(drive, dealRepository, folderRepository, checklistItemRepository,
                companyDocumentRepository, true);
        company = new Company();
        company.setId(UUID.randomUUID());
        company.setName("Manufyx");
        Deal deal = new Deal();
        deal.setCompany(company);
        item = new DocChecklistItem();
        item.setId(UUID.randomUUID());
        folder = new DealDriveFolder();
        folder.setDeal(deal);
        folder.setChecklistItem(item);
        folder.setDriveFolderId("sub1");
    }

    private CompanyDocument docWith(DocumentStatus status) {
        CompanyDocument doc = new CompanyDocument();
        doc.setStatus(status);
        when(companyDocumentRepository.findByCompanyIdAndChecklistItemId(company.getId(), item.getId()))
                .thenReturn(Optional.of(doc));
        return doc;
    }

    private void folderHasFileAt(OffsetDateTime createdAt) {
        when(drive.isConfigured()).thenReturn(true);
        when(folderRepository.findAllAwaitingFiles(any())).thenReturn(List.of(folder));
        when(drive.listFilesIn(List.of("sub1")))
                .thenReturn(List.of(new DriveFile("f1", "gst.pdf", "https://drive/f1", "sub1", createdAt)));
    }

    @Test
    void fileInSubfolderMarksPendingDocumentReceived() {
        folderHasFileAt(OffsetDateTime.now());
        CompanyDocument doc = docWith(DocumentStatus.PENDING);

        assertThat(service.sync()).isEqualTo(1);
        assertThat(doc.getStatus()).isEqualTo(DocumentStatus.RECEIVED);
        assertThat(doc.getSource()).isEqualTo(DocumentSource.DRIVE);
        assertThat(doc.getDriveFileUrl()).isEqualTo("https://drive/f1");
    }

    @Test
    void queriedDocumentStaysQueriedUntilANewerFileArrives() {
        folderHasFileAt(OffsetDateTime.now().minusDays(2));
        CompanyDocument doc = docWith(DocumentStatus.QUERY);

        assertThat(service.sync()).isZero();
        assertThat(doc.getStatus()).isEqualTo(DocumentStatus.QUERY);
        verify(companyDocumentRepository, never()).save(any());
    }

    @Test
    void doesNothingWhenDriveIsNotConnected() {
        assertThat(service.sync()).isZero();
        verify(drive, never()).listFilesIn(any());
    }

    @Test
    void sharingCanBeTurnedOff() {
        DealDriveService noShare = new DealDriveService(drive, dealRepository, folderRepository,
                checklistItemRepository, companyDocumentRepository, false);
        org.springframework.test.util.ReflectionTestUtils.setField(noShare, "entityManager",
                org.mockito.Mockito.mock(jakarta.persistence.EntityManager.class));
        UUID orgId = UUID.randomUUID();
        Deal deal = folder.getDeal();
        deal.setId(UUID.randomUUID());
        company.setContactEmail("someone@example.com");
        company.setEntityType(com.finotero.domain.enums.EntityType.PRIVATE_LIMITED_COMPANY);
        when(drive.isConfigured()).thenReturn(true);
        when(dealRepository.findByIdAndOrganizationId(deal.getId(), orgId)).thenReturn(Optional.of(deal));
        when(drive.createFolder(any(), any())).thenReturn(new GoogleDriveClient.DriveFolder("p", "u"));

        noShare.ensureFolders(deal.getId(), orgId);

        verify(drive).createFolder(any(), org.mockito.ArgumentMatchers.isNull());
        verify(drive, never()).shareAsEditor(any(), any(), any());
    }

    @Test
    void folderNameShowsProductAndAmount() {
        Deal deal = new Deal();
        deal.setCompany(company);
        Product product = new Product();
        product.setCode("PID");
        deal.setProduct(product);
        deal.setAmountRequested(new BigDecimal("5000000"));
        assertThat(DealDriveService.folderName(deal)).isEqualTo("Manufyx – PID 50 L");

        deal.setAmountRequested(new BigDecimal("15000000"));
        assertThat(DealDriveService.folderName(deal)).isEqualTo("Manufyx – PID 1.5 Cr");

        deal.setProduct(null);
        deal.setAmountRequested(null);
        assertThat(DealDriveService.folderName(deal)).isEqualTo("Manufyx");
    }
}
