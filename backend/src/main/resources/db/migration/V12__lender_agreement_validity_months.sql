-- lenders.agreement_valid_until (an absolute date) never matched the
-- frontend's Lender.agrValidityM (a duration in months, added to agrDate
-- client-side to compute expiry) — same "duration, not an end date"
-- pattern deals.mandate_validity_months already uses. Nothing reads or
-- writes the old column (LenderController/Service didn't exist yet), so
-- this is a shape fix, not a live-data migration; the backfill below is
-- best-effort for the one seed row that might have both dates set.

ALTER TABLE lenders ADD COLUMN agreement_validity_months INTEGER;

UPDATE lenders
-- date - date already yields an integer day count in Postgres, not an
-- interval — no EXTRACT(EPOCH FROM ...) needed (or usable) here.
SET agreement_validity_months = GREATEST(1, ROUND((agreement_valid_until - agreement_date) / 30.0))::int
WHERE agreement_date IS NOT NULL AND agreement_valid_until IS NOT NULL;

ALTER TABLE lenders DROP COLUMN agreement_valid_until;
