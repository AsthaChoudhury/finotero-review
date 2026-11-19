-- The original constraint (one application per deal+lender) blocks a
-- realistic case the raw sheet data surfaced: the same company applying
-- to the same lender for two different products under one deal (e.g. a
-- Term Loan and a WCDL, both through the same lender). Widen it to
-- deal+lender+product, which still blocks true duplicate submissions.
DROP INDEX IF EXISTS uq_application_deal_lender;

CREATE UNIQUE INDEX uq_application_deal_lender_product
ON applications(deal_id, lender_id, product_id)
WHERE deleted_at IS NULL
  AND lender_id IS NOT NULL;
