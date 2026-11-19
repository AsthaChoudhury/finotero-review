-- Lender empanelment documents (lender_documents) reference
-- doc_checklist_items, but every checklist item required a customer
-- entity_type — a lender has none. Add a scope so the same table holds both
-- checklists: CUSTOMER items keep a required entity_type, LENDER items have
-- none. Existing rows are all customer items, so they default to CUSTOMER.

ALTER TABLE doc_checklist_items
    ADD COLUMN scope TEXT NOT NULL DEFAULT 'CUSTOMER';

ALTER TABLE doc_checklist_items
    ADD CONSTRAINT chk_doc_checklist_scope
        CHECK (scope IN ('CUSTOMER', 'LENDER'));

ALTER TABLE doc_checklist_items
    ALTER COLUMN entity_type DROP NOT NULL;

ALTER TABLE doc_checklist_items
    ADD CONSTRAINT chk_doc_checklist_scope_entity_type
        CHECK ((scope = 'CUSTOMER' AND entity_type IS NOT NULL)
            OR (scope = 'LENDER' AND entity_type IS NULL));

-- The old unique index keyed on entity_type; with NULLs for lender items it
-- wouldn't stop duplicate lender doc names. One partial index per scope
-- (an enum-to-text cast can't go in an index expression: not IMMUTABLE).
DROP INDEX IF EXISTS uq_doc_checklist_name;

CREATE UNIQUE INDEX uq_doc_checklist_name
ON doc_checklist_items(organization_id, entity_type, lower(doc_name))
WHERE is_active = TRUE AND scope = 'CUSTOMER';

CREATE UNIQUE INDEX uq_doc_checklist_lender_name
ON doc_checklist_items(organization_id, lower(doc_name))
WHERE is_active = TRUE AND scope = 'LENDER';
