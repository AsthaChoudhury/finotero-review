-- lenders.agreement_status used its own vocabulary
-- (DRAFT/SENT/APPROVED/LIVE/EXPIRED) that never matched the frontend's
-- LAGR_ST (pending/drafted/sent/signed/live) — not a casing difference,
-- genuinely different states. Same fix as V9 applied to deals.status:
-- move off the native Postgres enum onto plain, frontend-matching text,
-- since nothing in the backend has ever read or written this column
-- (no LenderController/LenderService exists yet), so there's no real
-- data to reconcile — this is a mapping, not a migration of live state.

ALTER TABLE lenders ALTER COLUMN agreement_status DROP DEFAULT;
ALTER TABLE lenders ALTER COLUMN agreement_status TYPE TEXT USING agreement_status::text;
DROP TYPE lender_agreement_status;

UPDATE lenders SET agreement_status = CASE agreement_status
    WHEN 'DRAFT' THEN 'pending'
    WHEN 'SENT' THEN 'sent'
    WHEN 'APPROVED' THEN 'drafted'
    WHEN 'LIVE' THEN 'live'
    WHEN 'EXPIRED' THEN 'pending'
    ELSE 'pending'
END;

ALTER TABLE lenders
    ALTER COLUMN agreement_status SET DEFAULT 'pending',
    ADD CONSTRAINT chk_lenders_agreement_status
        CHECK (agreement_status IN ('pending', 'drafted', 'sent', 'signed', 'live'));
