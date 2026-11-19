-- Which customer documents are asked for before the first lender login
-- ('pre') and which only once a file has reached Login ('post'). Lender
-- (empanelment) items are always 'post'; the column is ignored for them.
-- Defaults mirror DocPhase.defaultFor; an admin can flip any item.
ALTER TABLE doc_checklist_items
    ADD COLUMN phase VARCHAR(4) NOT NULL DEFAULT 'post' CHECK (phase IN ('pre', 'post'));

UPDATE doc_checklist_items SET phase = 'pre'
WHERE scope = 'CUSTOMER'
  AND (doc_name ~* '(gst certificate|company pan card|gstr-3b|bank statement|audited financials)'
       OR (entity_type = 'SOLE_PROPRIETORSHIP' AND doc_name ~* '^self-attested pan card$'));
