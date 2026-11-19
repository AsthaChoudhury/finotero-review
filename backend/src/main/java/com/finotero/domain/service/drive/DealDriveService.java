package com.finotero.domain.service.drive;

import com.finotero.domain.entity.Company;
import com.finotero.domain.entity.CompanyDocument;
import com.finotero.domain.entity.Deal;
import com.finotero.domain.entity.DealDriveFolder;
import com.finotero.domain.entity.DocChecklistItem;
import com.finotero.domain.enums.ChecklistScope;
import com.finotero.domain.enums.DocumentSource;
import com.finotero.domain.enums.DocumentStatus;
import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.GoogleDriveException;
import com.finotero.domain.exception.ResourceNotFoundException;
import com.finotero.domain.repository.CompanyDocumentRepository;
import com.finotero.domain.repository.DealDriveFolderRepository;
import com.finotero.domain.repository.DealRepository;
import com.finotero.domain.repository.DocChecklistItemRepository;
import com.finotero.domain.service.drive.GoogleDriveClient.DriveFile;
import com.finotero.domain.service.drive.GoogleDriveClient.DriveFolder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.math.RoundingMode;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class DealDriveService {

    private static final Logger log = LoggerFactory.getLogger(DealDriveService.class);
    private static final Pattern FOLDER_URL = Pattern.compile("/folders/([A-Za-z0-9_-]+)");
    private static final BigDecimal CRORE = new BigDecimal("10000000");
    private static final BigDecimal LAKH = new BigDecimal("100000");

    private final GoogleDriveClient drive;
    private final DealRepository dealRepository;
    private final DealDriveFolderRepository folderRepository;
    private final DocChecklistItemRepository checklistItemRepository;
    private final CompanyDocumentRepository companyDocumentRepository;
    private final boolean shareWithCustomer;
    private static final Duration MANUAL_GAP = Duration.ofSeconds(30);
    private final Map<UUID, Instant> lastManualSync = new ConcurrentHashMap<>();

    @Lazy
    @Autowired
    private DealDriveService self;

    @PersistenceContext
    private EntityManager entityManager;

    public DealDriveService(GoogleDriveClient drive, DealRepository dealRepository,
            DealDriveFolderRepository folderRepository, DocChecklistItemRepository checklistItemRepository,
            CompanyDocumentRepository companyDocumentRepository,
            @Value("${app.drive.share-with-customer:true}") boolean shareWithCustomer) {
        this.shareWithCustomer = shareWithCustomer;
        this.drive = drive;
        this.dealRepository = dealRepository;
        this.folderRepository = folderRepository;
        this.checklistItemRepository = checklistItemRepository;
        this.companyDocumentRepository = companyDocumentRepository;
    }

    public boolean isEnabled() {
        return drive.isConfigured();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = GoogleDriveException.class)
    public void ensureFolders(UUID dealId, UUID orgId) {
        ensureFolders(dealId, orgId, null, true);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = GoogleDriveException.class)
    public void ensureFolders(UUID dealId, UUID orgId, UUID userId, boolean isAdmin) {
        Deal deal = dealRepository.findByIdAndOrganizationId(dealId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Deal", "id", dealId));
        if (!isAdmin && (deal.getAssignedTo() == null || !deal.getAssignedTo().getId().equals(userId))) {
            throw new AccessDeniedException("You are not assigned to this deal");
        }
        if (!isEnabled()) {
            throw new BadRequestException("Google Drive isn't connected yet");
        }
        folderRepository.lockForDeal("deal-drive:" + dealId);
        entityManager.refresh(deal);
        Company company = deal.getCompany();

        String folderId = deal.getDriveFolderId();
        if (folderId == null) {
            folderId = adoptOrCreateDealFolder(deal);
        }

        Set<UUID> have = folderRepository.findAllByDealId(dealId).stream()
                .map(f -> f.getChecklistItem().getId()).collect(Collectors.toSet());
        for (DocChecklistItem item : checklistItemRepository.findAllByOrganizationIdAndEntityType(orgId,
                company.getEntityType())) {
            if (item.getScope() != ChecklistScope.CUSTOMER || have.contains(item.getId())) {
                continue;
            }
            DriveFolder sub = drive.createFolder(item.getDocName(), folderId);
            DealDriveFolder row = new DealDriveFolder();
            row.setDeal(deal);
            row.setChecklistItem(item);
            row.setDriveFolderId(sub.id());
            folderRepository.save(row);
        }
    }

    private String adoptOrCreateDealFolder(Deal deal) {
        String pasted = deal.getDriveFolderUrl();
        if (pasted != null && !pasted.isBlank()) {
            Matcher m = FOLDER_URL.matcher(pasted);
            if (m.find() && drive.canAddFilesTo(m.group(1))) {
                folderRepository.setDealFolder(deal.getId(), m.group(1), pasted);
                entityManager.refresh(deal);
                return m.group(1);
            }
            log.info("Deal {}: pasted Drive link isn't a folder Finotero can add to; making a new one", deal.getId());
        }
        Company company = deal.getCompany();
        DriveFolder folder = drive.createFolder(folderName(deal), null);
        folderRepository.setDealFolder(deal.getId(), folder.id(), folder.url());
        entityManager.refresh(deal);
        if (shareWithCustomer && company.getContactEmail() != null && !company.getContactEmail().isBlank()) {
            try {
                drive.shareAsEditor(folder.id(), company.getContactEmail().trim(),
                        "Please add each document to its matching folder. Thank you.");
            } catch (GoogleDriveException e) {
                log.warn("Couldn't share Drive folder for deal {}: {}", deal.getId(), e.getMessage());
            }
        }
        return folder.id();
    }

    static String folderName(Deal deal) {
        StringBuilder name = new StringBuilder(deal.getCompany().getName());
        String code = deal.getProduct() != null ? deal.getProduct().getCode() : null;
        String amount = amountLabel(deal.getAmountRequested());
        if (code != null || amount != null) {
            name.append(" –");
            if (code != null) {
                name.append(' ').append(code);
            }
            if (amount != null) {
                name.append(' ').append(amount);
            }
        }
        return name.toString();
    }

    static String amountLabel(BigDecimal rupees) {
        if (rupees == null || rupees.signum() <= 0) {
            return null;
        }
        if (rupees.compareTo(CRORE) >= 0) {
            return rupees.divide(CRORE, 2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString() + " Cr";
        }
        if (rupees.compareTo(LAKH) >= 0) {
            return rupees.divide(LAKH, 2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString() + " L";
        }
        return "₹" + rupees.stripTrailingZeros().toPlainString();
    }

    @Transactional
    public int sync() {
        return sync(null);
    }

    public int syncNow(UUID orgId) {
        Instant now = Instant.now();
        Instant last = lastManualSync.get(orgId);
        if (last != null && last.plus(MANUAL_GAP).isAfter(now)) {
            long wait = Duration.between(now, last.plus(MANUAL_GAP)).toSeconds() + 1;
            throw new BadRequestException("Drive was checked a moment ago. Try again in " + wait + " seconds.");
        }
        lastManualSync.put(orgId, now);
        return self.sync(orgId);
    }

    @Transactional
    public int sync(UUID orgId) {
        if (!isEnabled()) {
            return 0;
        }
        List<DealDriveFolder> awaiting = folderRepository.findAllAwaitingFiles(
                EnumSet.of(DocumentStatus.RECEIVED, DocumentStatus.SENT)).stream()
                .filter(f -> orgId == null || orgId.equals(f.getDeal().getOrganization().getId()))
                .toList();
        if (awaiting.isEmpty()) {
            return 0;
        }
        Map<String, DriveFile> newestInFolder = drive.listFilesIn(
                awaiting.stream().map(DealDriveFolder::getDriveFolderId).toList()).stream()
                .collect(Collectors.toMap(DriveFile::parentId, Function.identity(), DealDriveService::newer));
        Map<String, DealDriveFolder> folderFor = new LinkedHashMap<>();
        Map<String, DriveFile> newestFor = new HashMap<>();
        for (DealDriveFolder folder : awaiting) {
            DriveFile file = newestInFolder.get(folder.getDriveFolderId());
            if (file == null) {
                continue;
            }
            String key = folder.getDeal().getCompany().getId() + "/" + folder.getChecklistItem().getId();
            folderFor.putIfAbsent(key, folder);
            newestFor.merge(key, file, DealDriveService::newer);
        }

        int changed = 0;
        for (Map.Entry<String, DealDriveFolder> entry : folderFor.entrySet()) {
            DriveFile file = newestFor.get(entry.getKey());
            Company company = entry.getValue().getDeal().getCompany();
            DocChecklistItem item = entry.getValue().getChecklistItem();
            companyDocumentRepository.ensureRow(company.getId(), item.getId());
            CompanyDocument doc = companyDocumentRepository
                    .findByCompanyIdAndChecklistItemId(company.getId(), item.getId()).orElseThrow();
            boolean waiting = doc.getStatus() == DocumentStatus.PENDING
                    || (doc.getStatus() == DocumentStatus.QUERY && file.createdAt().isAfter(doc.getUpdatedAt()));
            if (!waiting) {
                continue;
            }
            doc.setStatus(DocumentStatus.RECEIVED);
            doc.setSource(DocumentSource.DRIVE);
            doc.setDriveFileId(file.id());
            doc.setDriveFileUrl(file.url());
            doc.setUpdatedBy(null);
            companyDocumentRepository.save(doc);
            changed++;
        }
        return changed;
    }

    private static DriveFile newer(DriveFile a, DriveFile b) {
        return a.createdAt().isAfter(b.createdAt()) ? a : b;
    }
}
