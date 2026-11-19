-- Same class of gap V9 closed for mandate fields, just missed in that
-- pass: renewal status and the status-update cadence/last-sent tracking
-- (CADENCE/REN_ST in the frontend's pipeline.ts) were never backed on
-- Deal either — this became visible while wiring CustomerDetail.tsx.

ALTER TABLE deals
    ADD COLUMN renewal_status TEXT
        CHECK (renewal_status IN ('Due', 'Under discussion', 'Applied', 'Renewed', 'Dropped')),
    ADD COLUMN cadence TEXT NOT NULL DEFAULT 'off'
        CHECK (cadence IN ('3day', 'weekly', 'fortnight', 'monthly', 'off')),
    ADD COLUMN last_status_at TIMESTAMPTZ;
