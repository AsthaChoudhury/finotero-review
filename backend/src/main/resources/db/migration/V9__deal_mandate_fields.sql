-- deals.status was the old customers.status column, carried over unchanged
-- by the Company/Deal split — free text, never actually constrained or
-- consistently used. The frontend's Mandate panel needs a real mandate
-- workflow (status/fee/validity/trigger/exclusivity/text/timestamps),
-- mirroring the one lenders already have (agreement_status/agreement_text/
-- agreement_date/agreement_valid_until/approved_at/sent_at/live_at) —
-- this was a half-built parallel structure, not a deliberate omission.

-- Repurpose the vestigial status column as the real mandate status,
-- coercing any stray existing values to a safe default rather than
-- failing the migration.
ALTER TABLE deals RENAME COLUMN status TO mandate_status;

UPDATE deals
SET mandate_status = 'pending'
WHERE mandate_status IS NULL
   OR mandate_status NOT IN ('pending', 'drafted', 'sent', 'signed');

ALTER TABLE deals
    ALTER COLUMN mandate_status SET DEFAULT 'pending',
    ALTER COLUMN mandate_status SET NOT NULL,
    ADD CONSTRAINT chk_deals_mandate_status
        CHECK (mandate_status IN ('pending', 'drafted', 'sent', 'signed'));

ALTER TABLE deals
    ADD COLUMN mandate_fee_pct NUMERIC(6,3),
    ADD COLUMN mandate_validity_months INTEGER,
    ADD COLUMN mandate_min_fee NUMERIC(18,2),
    ADD COLUMN mandate_trigger TEXT
        CHECK (mandate_trigger IN ('disbursement', 'sanction')),
    ADD COLUMN mandate_exclusive TEXT
        CHECK (mandate_exclusive IN ('Non-exclusive', 'Exclusive')),
    ADD COLUMN mandate_text TEXT,
    ADD COLUMN mandate_approved_at TIMESTAMPTZ,
    ADD COLUMN mandate_sent_at TIMESTAMPTZ,
    ADD COLUMN mandate_fwd_at TIMESTAMPTZ;
