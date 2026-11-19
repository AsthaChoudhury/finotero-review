-- ApplicationServiceImpl.createApplication only refuses a second file for the
-- same deal + lender + product while the first is still active
-- (existsActiveApplication excludes REJECTED, CUSTREJ and DISBURSED), so a
-- lender can be re-approached after a rejection, or for a fresh round after
-- a disbursement. The V8 index still counted those settled files, so the
-- insert passed the service check and then failed on the constraint with a
-- 500. Narrow the index to the same "active" definition.
DROP INDEX IF EXISTS uq_application_deal_lender_product;

CREATE UNIQUE INDEX uq_application_deal_lender_product
ON applications(deal_id, lender_id, product_id)
WHERE deleted_at IS NULL
  AND lender_id IS NOT NULL
  AND status NOT IN ('REJECTED', 'CUSTREJ', 'DISBURSED');
