-- The stage a file was at when it was put on hold. A file on hold may only
-- resume at that stage (or be rejected), so Hold can't be used to skip
-- Login or Sanction (ApplicationServiceImpl.changeStatus). Null for files
-- that were already on hold before this column existed: they keep the old
-- rule (resume at any stage).
ALTER TABLE applications ADD COLUMN hold_from_status application_status;
