package com.finotero.domain.service.drive;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class DealDriveListener {

    private static final Logger log = LoggerFactory.getLogger(DealDriveListener.class);

    private final DealDriveService dealDriveService;

    public DealDriveListener(DealDriveService dealDriveService) {
        this.dealDriveService = dealDriveService;
    }

    @Async
    @TransactionalEventListener
    public void onDocsStage(DocsStageReachedEvent event) {
        if (!dealDriveService.isEnabled()) {
            return;
        }
        try {
            dealDriveService.ensureFolders(event.dealId(), event.orgId());
        } catch (RuntimeException e) {
            log.warn("Couldn't make Drive folders for deal {}: {}", event.dealId(), e.getMessage());
        }
    }

    @Scheduled(initialDelay = 60_000, fixedDelayString = "${app.drive.poll-interval-ms:300000}")
    public void syncFromDrive() {
        try {
            int changed = dealDriveService.sync();
            if (changed > 0) {
                log.info("Marked {} document(s) received from Google Drive", changed);
            }
        } catch (RuntimeException e) {
            log.warn("Google Drive sync failed: {}", e.getMessage());
        }
    }
}
