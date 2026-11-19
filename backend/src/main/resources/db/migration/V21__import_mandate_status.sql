-- The sheet's Mandate Status (Yes/No), staged so commit can set the deal's
-- mandate status.
ALTER TABLE import_rows ADD COLUMN mandate_status_raw TEXT;
