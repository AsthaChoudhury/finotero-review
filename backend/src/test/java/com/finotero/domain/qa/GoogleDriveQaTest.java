package com.finotero.domain.qa;

import com.finotero.domain.config.DefaultDocChecklistSeeder;
import com.finotero.domain.dto.application.ChangeApplicationStatusRequestDto;
import com.finotero.domain.dto.company.CompanyRequest;
import com.finotero.domain.entity.CompanyDocument;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.enums.ApplicationStatus;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.DocumentSource;
import com.finotero.domain.enums.DocumentStatus;
import com.finotero.domain.enums.EntityType;
import com.finotero.domain.exception.GoogleDriveException;
import com.finotero.domain.repository.CompanyDocumentRepository;
import com.finotero.domain.repository.DealDriveFolderRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.service.drive.DealDriveService;
import com.finotero.domain.service.drive.GoogleDriveClient;
import com.finotero.domain.service.drive.GoogleDriveClient.DriveFile;
import com.finotero.domain.service.drive.GoogleDriveClient.DriveFolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.drive.poll-interval-ms=3600000")
@AutoConfigureMockMvc
class GoogleDriveQaTest extends QaTestBase {

    @MockitoBean GoogleDriveClient drive;
    @Autowired DealDriveService dealDriveService;
    @Autowired DefaultDocChecklistSeeder checklistSeeder;
    @Autowired DocChecklistItemRepository checklistItemRepository;
    @Autowired DealDriveFolderRepository folderRepository;
    @Autowired CompanyDocumentRepository companyDocumentRepository;
    @Autowired DealRepository dealRepository;
    @Autowired JdbcTemplate jdbc;

    private final List<Tenant> tenants = new ArrayList<>();
    private final AtomicInteger folderSeq = new AtomicInteger();
    private Tenant t;

    @BeforeEach
    void setUp() {
        when(drive.isConfigured()).thenReturn(true);
        when(drive.createFolder(anyString(), any())).thenAnswer(inv -> {
            String id = "f" + folderSeq.incrementAndGet();
            return new DriveFolder(id, "https://drive.google.com/drive/folders/" + id);
        });
        t = newTenant("drive");
    }

    @AfterEach
    void purge() {
        tenants.forEach(x -> Purge.organisation(jdbc, x.orgId()));
    }

    private Tenant newTenant(String label) {
        Tenant x = tenant(label);
        tenants.add(x);
        checklistSeeder.seedIfEmpty(x.org);
        jdbc.update("UPDATE companies SET contact_email = 'owner@example.com' WHERE id = ?", x.companyId);
        return x;
    }

    private List<DocChecklistItem> customerItems(Tenant x) {
        return checklistItemRepository.findAllByOrganizationIdAndEntityType(x.orgId(),
                EntityType.PRIVATE_LIMITED_COMPANY).stream()
                .filter(i -> i.getScope() == ChecklistScope.CUSTOMER).toList();
    }

    private Map<UUID, String> subfolders(UUID dealId) {
        Map<UUID, String> out = new ConcurrentHashMap<>();
        folderRepository.findAllByDealId(dealId)
                .forEach(f -> out.put(f.getChecklistItem().getId(), f.getDriveFolderId()));
        return out;
    }

    private String dealFolderId(UUID dealId) {
        return jdbc.queryForObject("SELECT drive_folder_id FROM deals WHERE id = ?", String.class, dealId);
    }

    private void moveTo(ApplicationStatus s) {
        applicationService.changeStatus(t.applicationId, new ChangeApplicationStatusRequestDto(s, null), t.orgId(),
                t.admin.getId(), true);
    }

    private CompanyDocument doc(Tenant x, DocChecklistItem item) {
        return companyDocumentRepository.findByCompanyIdAndChecklistItemId(x.companyId, item.getId()).orElse(null);
    }

    private void setDoc(Tenant x, DocChecklistItem item, DocumentStatus st, OffsetDateTime updatedAt) {
        jdbc.update("INSERT INTO company_documents (company_id, checklist_item_id, status, updated_at) "
                + "VALUES (?, ?, ?::document_status, ?) ON CONFLICT (company_id, checklist_item_id) "
                + "DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at",
                x.companyId, item.getId(), st.name(), updatedAt);
    }

    private void driveHas(List<DriveFile> files) {
        doAnswer(inv -> {
            Collection<String> asked = inv.getArgument(0);
            return files.stream().filter(f -> asked.contains(f.parentId())).toList();
        }).when(drive).listFilesIn(any());
    }

    private static DriveFile file(String id, String parent, OffsetDateTime at) {
        return new DriveFile(id, id + ".pdf", "https://drive.google.com/file/d/" + id, parent, at);
    }

    private void awaitFolders(UUID dealId, int expected) throws InterruptedException {
        long until = System.currentTimeMillis() + 10_000;
        while (System.currentTimeMillis() < until) {
            if (subfolders(dealId).size() == expected) {
                return;
            }
            Thread.sleep(50);
        }
        assertThat(subfolders(dealId)).hasSize(expected);
    }


    @Test
    void reachingDocsPendingMakesTheDealFolderWithASubfolderPerCustomerDocument() throws Exception {
        List<DocChecklistItem> items = customerItems(t);
        assertThat(items).isNotEmpty();

        moveTo(ApplicationStatus.MANDATE);
        verify(drive, never()).createFolder(anyString(), any());
        moveTo(ApplicationStatus.DOCS);

        awaitFolders(t.dealId, items.size());
        String parent = dealFolderId(t.dealId);
        assertThat(parent).isNotNull();
        assertThat(jdbc.queryForObject("SELECT drive_folder_url FROM deals WHERE id = ?", String.class, t.dealId))
                .isEqualTo("https://drive.google.com/drive/folders/" + parent);
        verify(drive).createFolder(eq("drive Textiles – 50 L"), isNull());
        for (DocChecklistItem item : items) {
            verify(drive).createFolder(item.getDocName(), parent);
        }
        assertThat(subfolders(t.dealId).keySet())
                .containsExactlyInAnyOrderElementsOf(items.stream().map(DocChecklistItem::getId).toList());
        verify(drive).shareAsEditor(eq(parent), eq("owner@example.com"), anyString());
    }

    @Test
    void lenderDocumentsAndOtherEntityTypesGetNoSubfolder() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        List<UUID> made = List.copyOf(subfolders(t.dealId).keySet());
        assertThat(made).hasSize(customerItems(t).size());
        assertThat(checklistItemRepository.findAllById(made))
                .allMatch(i -> i.getScope() == ChecklistScope.CUSTOMER
                        && i.getEntityType() == EntityType.PRIVATE_LIMITED_COMPANY);
    }

    @Test
    void runningAgainOnlyAddsFoldersForNewChecklistItems() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        int first = folderSeq.get();
        String parent = dealFolderId(t.dealId);

        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(folderSeq.get()).isEqualTo(first);

        DocChecklistItem extra = new DocChecklistItem();
        extra.setOrganization(t.org);
        extra.setEntityType(EntityType.PRIVATE_LIMITED_COMPANY);
        extra.setDocName("Board resolution");
        checklistItemRepository.save(extra);

        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(folderSeq.get()).isEqualTo(first + 1);
        verify(drive).createFolder("Board resolution", parent);
        assertThat(dealFolderId(t.dealId)).isEqualTo(parent);
        verify(drive, times(1)).shareAsEditor(anyString(), anyString(), anyString());
    }

    @Test
    void twoRunsAtOnceMakeOneFolder() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<?>> runs = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                runs.add(pool.submit(() -> {
                    go.await();
                    dealDriveService.ensureFolders(t.dealId, t.orgId());
                    return null;
                }));
            }
            go.countDown();
            for (Future<?> r : runs) {
                r.get(20, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }
        verify(drive, times(1)).createFolder(anyString(), isNull());
        assertThat(folderSeq.get()).isEqualTo(1 + customerItems(t).size());
    }

    @Test
    void aDriveFailureMidwayKeepsWhatWasMadeAndARetryFinishesIt() {
        List<DocChecklistItem> items = customerItems(t);
        String third = items.get(2).getDocName();
        when(drive.createFolder(eq(third), anyString()))
                .thenThrow(new GoogleDriveException("Drive down", null));

        assertThatThrownBy(() -> dealDriveService.ensureFolders(t.dealId, t.orgId()))
                .isInstanceOf(GoogleDriveException.class);
        String parent = dealFolderId(t.dealId);
        assertThat(parent).isNotNull();
        assertThat(subfolders(t.dealId)).hasSize(2);

        when(drive.createFolder(eq(third), anyString())).thenReturn(new DriveFolder("late", "u"));
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(subfolders(t.dealId)).hasSize(items.size());
        assertThat(dealFolderId(t.dealId)).isEqualTo(parent);
        verify(drive, times(1)).createFolder(anyString(), isNull());
    }

    @Test
    void aFailedShareStillLeavesAWorkingFolder() {
        doThrow(new GoogleDriveException("bad address", null)).when(drive)
                .shareAsEditor(anyString(), anyString(), anyString());
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(subfolders(t.dealId)).hasSize(customerItems(t).size());
    }

    @Test
    void noContactEmailMeansNoShare() {
        jdbc.update("UPDATE companies SET contact_email = NULL WHERE id = ?", t.companyId);
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        verify(drive, never()).shareAsEditor(anyString(), anyString(), anyString());
    }

    @Test
    void aPastedFolderLinkIsKeptAndFilledIn() {
        String link = "https://drive.google.com/drive/folders/Pasted_Id-1?usp=sharing";
        jdbc.update("UPDATE deals SET drive_folder_url = ? WHERE id = ?", link, t.dealId);
        when(drive.canAddFilesTo("Pasted_Id-1")).thenReturn(true);
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(dealFolderId(t.dealId)).isEqualTo("Pasted_Id-1");
        verify(drive, never()).createFolder(anyString(), isNull());
        verify(drive, never()).shareAsEditor(anyString(), anyString(), anyString());
        verify(drive, times(customerItems(t).size())).createFolder(anyString(), eq("Pasted_Id-1"));
    }

    @Test
    void aPastedLinkFinoteroCannotUseIsReplacedByANewFolder() {
        jdbc.update("UPDATE deals SET drive_folder_url = ? WHERE id = ?",
                "https://drive.google.com/drive/folders/SomeoneElses", t.dealId);
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        String made = dealFolderId(t.dealId);
        assertThat(made).isNotEqualTo("SomeoneElses");
        assertThat(jdbc.queryForObject("SELECT drive_folder_url FROM deals WHERE id = ?", String.class, t.dealId))
                .isEqualTo("https://drive.google.com/drive/folders/" + made);
        verify(drive, never()).createFolder(anyString(), eq("SomeoneElses"));

        jdbc.update("UPDATE deals SET drive_folder_id = NULL, drive_folder_url = 'https://example.com/not-drive' "
                + "WHERE id = ?", t.dealId);
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(dealFolderId(t.dealId)).isNotNull();
    }

    @Test
    void stageChangeSucceedsEvenWhenDriveIsDown() throws Exception {
        when(drive.createFolder(anyString(), any())).thenThrow(new GoogleDriveException("down", null));
        moveTo(ApplicationStatus.MANDATE);
        moveTo(ApplicationStatus.DOCS);
        assertThat(jdbc.queryForObject("SELECT status::text FROM applications WHERE id = ?", String.class,
                t.applicationId)).isEqualTo("DOCS");
        Thread.sleep(500);
        assertThat(dealFolderId(t.dealId)).isNull();
    }

    @Test
    void editingTheDealWhileFoldersAreMadeDoesNotConflict() {
        Long before = jdbc.queryForObject("SELECT version FROM deals WHERE id = ?", Long.class, t.dealId);
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        assertThat(jdbc.queryForObject("SELECT version FROM deals WHERE id = ?", Long.class, t.dealId))
                .isEqualTo(before);
    }


    @Test
    void buttonEndpointMakesFoldersAndReturnsTheLink() throws Exception {
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.driveFolderUrl").value(org.hamcrest.Matchers.startsWith(
                        "https://drive.google.com/drive/folders/")));
        assertThat(subfolders(t.dealId)).hasSize(customerItems(t).size());
    }

    @Test
    void onlyTheAssignedAgentOrAnAdminCanMakeFolders() throws Exception {
        var other = user(t.org, com.finotero.domain.enums.UserRole.AGENT, "other", "pw-other-123");
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder").header("Authorization", bearer(other)))
                .andExpect(status().isForbidden());
        Tenant elsewhere = newTenant("elsewhere");
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder")
                .header("Authorization", bearer(elsewhere.admin)))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder"))
                .andExpect(status().isUnauthorized());
        verify(drive, never()).createFolder(anyString(), any());
    }

    @Test
    void driveErrorsReachTheUserAsBadGateway() throws Exception {
        when(drive.createFolder(anyString(), any())).thenThrow(new GoogleDriveException("secret detail", null));
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder").header("Authorization", bearer(t.admin)))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("secret detail"))));
    }

    @Test
    void notConnectedIsABadRequestAndStatusSaysSo() throws Exception {
        when(drive.isConfigured()).thenReturn(false);
        mockMvc.perform(get("/api/v1/deals/drive/status").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.enabled").value(false));
        mockMvc.perform(post("/api/v1/deals/" + t.dealId + "/drive-folder").header("Authorization", bearer(t.admin)))
                .andExpect(status().isBadRequest());
        when(drive.isConfigured()).thenReturn(true);
        mockMvc.perform(get("/api/v1/deals/drive/status").header("Authorization", bearer(t.agent)))
                .andExpect(jsonPath("$.data.enabled").value(true));
    }

    @Test
    void readNewFilesEndpointRunsTheSyncNow() throws Exception {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        DocChecklistItem item = customerItems(t).get(0);
        Tenant other = newTenant("other");
        dealDriveService.ensureFolders(other.dealId, other.orgId());
        DocChecklistItem theirs = customerItems(other).get(0);
        driveHas(List.of(file("now", subfolders(t.dealId).get(item.getId()), OffsetDateTime.now()),
                file("theirs", subfolders(other.dealId).get(theirs.getId()), OffsetDateTime.now())));
        mockMvc.perform(post("/api/v1/deals/drive/sync").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.updated").value(1));
        assertThat(doc(t, item).getStatus()).isEqualTo(DocumentStatus.RECEIVED);
        assertThat(doc(other, theirs)).matches(d -> d == null || d.getStatus() == DocumentStatus.PENDING);
        mockMvc.perform(post("/api/v1/deals/drive/sync")).andExpect(status().isUnauthorized());
        when(drive.isConfigured()).thenReturn(false);
        mockMvc.perform(post("/api/v1/deals/drive/sync").header("Authorization", bearer(t.agent)))
                .andExpect(status().isBadRequest());
    }


    @Test
    void aFileInASubfolderMarksThatDocumentReceivedFromDrive() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        List<DocChecklistItem> items = customerItems(t);
        Map<UUID, String> subs = subfolders(t.dealId);
        DocChecklistItem gst = items.get(0);
        DocChecklistItem untouched = items.get(1);
        OffsetDateTime now = OffsetDateTime.now();
        driveHas(List.of(file("old", subs.get(gst.getId()), now.minusHours(1)),
                file("new", subs.get(gst.getId()), now)));

        assertThat(dealDriveService.sync()).isEqualTo(1);
        CompanyDocument d = doc(t, gst);
        assertThat(d.getStatus()).isEqualTo(DocumentStatus.RECEIVED);
        assertThat(d.getSource()).isEqualTo(DocumentSource.DRIVE);
        assertThat(d.getDriveFileId()).isEqualTo("new");
        assertThat(d.getDriveFileUrl()).isEqualTo("https://drive.google.com/file/d/new");
        assertThat(d.getUpdatedBy()).isNull();
        CompanyDocument other = doc(t, untouched);
        assertThat(other == null || other.getStatus() == DocumentStatus.PENDING).isTrue();

        assertThat(dealDriveService.sync()).isZero();
    }

    @Test
    void receivedAndSentDocumentsAreNeverTouched() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        List<DocChecklistItem> items = customerItems(t);
        Map<UUID, String> subs = subfolders(t.dealId);
        setDoc(t, items.get(0), DocumentStatus.RECEIVED, OffsetDateTime.now().minusDays(3));
        setDoc(t, items.get(1), DocumentStatus.SENT, OffsetDateTime.now().minusDays(3));
        driveHas(List.of(file("a", subs.get(items.get(0).getId()), OffsetDateTime.now()),
                file("b", subs.get(items.get(1).getId()), OffsetDateTime.now())));

        assertThat(dealDriveService.sync()).isZero();
        assertThat(doc(t, items.get(0)).getSource()).isNull();
        assertThat(doc(t, items.get(1)).getStatus()).isEqualTo(DocumentStatus.SENT);
    }

    @Test
    void aQueriedDocumentWaitsForAFileNewerThanTheQuery() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        DocChecklistItem item = customerItems(t).get(0);
        String sub = subfolders(t.dealId).get(item.getId());
        OffsetDateTime queriedAt = OffsetDateTime.now().minusHours(2);
        setDoc(t, item, DocumentStatus.QUERY, queriedAt);

        driveHas(List.of(file("before", sub, queriedAt.minusHours(1))));
        assertThat(dealDriveService.sync()).isZero();
        assertThat(doc(t, item).getStatus()).isEqualTo(DocumentStatus.QUERY);

        driveHas(List.of(file("before", sub, queriedAt.minusHours(1)), file("after", sub, OffsetDateTime.now())));
        assertThat(dealDriveService.sync()).isEqualTo(1);
        assertThat(doc(t, item).getStatus()).isEqualTo(DocumentStatus.RECEIVED);
        assertThat(doc(t, item).getDriveFileId()).isEqualTo("after");
    }

    @Test
    void twoDealsForOneCustomerUpdateTheDocumentOnce() {
        UUID second = dealService.createDeal(dealRequest(t.companyId, t.agent.getId()), t.orgId(), t.admin.getId(),
                true).id();
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        dealDriveService.ensureFolders(second, t.orgId());
        DocChecklistItem item = customerItems(t).get(0);
        driveHas(List.of(file("one", subfolders(t.dealId).get(item.getId()), OffsetDateTime.now()),
                file("two", subfolders(second).get(item.getId()), OffsetDateTime.now())));

        assertThat(dealDriveService.sync()).isEqualTo(1);
        assertThat(doc(t, item).getStatus()).isEqualTo(DocumentStatus.RECEIVED);
    }

    @Test
    void aNewUploadInOneDealsFolderIsNotHiddenByAnOldFileInAnother() {
        UUID second = dealService.createDeal(dealRequest(t.companyId, t.agent.getId()), t.orgId(), t.admin.getId(),
                true).id();
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        dealDriveService.ensureFolders(second, t.orgId());
        DocChecklistItem item = customerItems(t).get(0);
        OffsetDateTime queriedAt = OffsetDateTime.now().minusHours(2);
        setDoc(t, item, DocumentStatus.QUERY, queriedAt);
        driveHas(List.of(file("stale", subfolders(t.dealId).get(item.getId()), queriedAt.minusDays(1)),
                file("fresh", subfolders(second).get(item.getId()), OffsetDateTime.now())));

        assertThat(dealDriveService.sync()).isEqualTo(1);
        assertThat(doc(t, item).getStatus()).isEqualTo(DocumentStatus.RECEIVED);
        assertThat(doc(t, item).getDriveFileId()).isEqualTo("fresh");
    }

    @Test
    void readNewFilesCanOnlyRunEveryThirtySeconds() throws Exception {
        mockMvc.perform(post("/api/v1/deals/drive/sync").header("Authorization", bearer(t.agent)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/deals/drive/sync").header("Authorization", bearer(t.admin)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Try again in")));
        Tenant other = newTenant("other");
        mockMvc.perform(post("/api/v1/deals/drive/sync").header("Authorization", bearer(other.agent)))
                .andExpect(status().isOk());
    }

    @Test
    void deletedDealsAndOtherOrganisationsAreKeptApart() {
        Tenant other = newTenant("other");
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        dealDriveService.ensureFolders(other.dealId, other.orgId());
        DocChecklistItem mine = customerItems(t).get(0);
        DocChecklistItem theirs = customerItems(other).get(0);
        String mySub = subfolders(t.dealId).get(mine.getId());
        driveHas(List.of(file("x", mySub, OffsetDateTime.now()),
                file("y", subfolders(other.dealId).get(theirs.getId()), OffsetDateTime.now())));

        jdbc.update("UPDATE deals SET deleted_at = now() WHERE id = ?", other.dealId);
        assertThat(dealDriveService.sync()).isEqualTo(1);
        assertThat(doc(t, mine).getDriveFileId()).isEqualTo("x");
        assertThat(doc(other, theirs)).matches(d -> d == null || d.getStatus() == DocumentStatus.PENDING);
    }

    @Test
    void syncDoesNothingWhenDriveIsNotConnectedOrDown() {
        dealDriveService.ensureFolders(t.dealId, t.orgId());
        when(drive.isConfigured()).thenReturn(false);
        assertThat(dealDriveService.sync()).isZero();
        verify(drive, never()).listFilesIn(any());

        when(drive.isConfigured()).thenReturn(true);
        doThrow(new GoogleDriveException("down", null)).when(drive).listFilesIn(any());
        assertThatThrownBy(() -> dealDriveService.sync()).isInstanceOf(GoogleDriveException.class);
    }
}
