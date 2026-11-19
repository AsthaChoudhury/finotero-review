-- ============================================================
-- FINOTERO V5
-- Split `customers` into `companies` (stable identity: name, entity
-- type, contact) and `deals` (one requirement/mandate per company —
-- a company can have several open at once, e.g. Insolare: PID
-- mandated through Tap, Leasing not mandated through ORIX).
--
-- Also aligns entity_type and document_status with the values the
-- product actually uses, and fixes the default_product/default_product_id
-- column mix-up left behind by V3/V4.
-- ============================================================

-- ------------------------------------------------------------
-- 1. entity_type: INDIVIDUAL/COMPANY -> the three real legal forms
-- ------------------------------------------------------------
CREATE TYPE entity_type_new AS ENUM (
    'SOLE_PROPRIETORSHIP',
    'PRIVATE_LIMITED_COMPANY',
    'PARTNERSHIP_FIRM_LLP'
);

ALTER TABLE customers
    ALTER COLUMN entity_type TYPE entity_type_new
    USING (CASE entity_type::text
             WHEN 'INDIVIDUAL' THEN 'SOLE_PROPRIETORSHIP'
             ELSE 'PRIVATE_LIMITED_COMPANY'
           END)::entity_type_new;

ALTER TABLE doc_checklist_items
    ALTER COLUMN entity_type TYPE entity_type_new
    USING (CASE entity_type::text
             WHEN 'INDIVIDUAL' THEN 'SOLE_PROPRIETORSHIP'
             ELSE 'PRIVATE_LIMITED_COMPANY'
           END)::entity_type_new;

DROP TYPE entity_type;
ALTER TYPE entity_type_new RENAME TO entity_type;

-- ------------------------------------------------------------
-- 2. document_status: PENDING/RECEIVED/VERIFIED/REJECTED ->
--    PENDING/RECEIVED/SENT/QUERY (matches the app's DOC_STATES)
-- ------------------------------------------------------------
CREATE TYPE document_status_new AS ENUM ('PENDING', 'RECEIVED', 'SENT', 'QUERY');

ALTER TABLE customer_documents
    ALTER COLUMN status DROP DEFAULT,
    ALTER COLUMN status TYPE document_status_new
    USING (CASE status::text
             WHEN 'VERIFIED' THEN 'RECEIVED'
             WHEN 'REJECTED' THEN 'QUERY'
             ELSE status::text
           END)::document_status_new,
    ALTER COLUMN status SET DEFAULT 'PENDING';

ALTER TABLE lender_documents
    ALTER COLUMN status DROP DEFAULT,
    ALTER COLUMN status TYPE document_status_new
    USING (CASE status::text
             WHEN 'VERIFIED' THEN 'RECEIVED'
             WHEN 'REJECTED' THEN 'QUERY'
             ELSE status::text
           END)::document_status_new,
    ALTER COLUMN status SET DEFAULT 'PENDING';

DROP TYPE document_status;
ALTER TYPE document_status_new RENAME TO document_status;

-- customer_documents/lender_documents no longer have a "verified" or
-- "rejected" concept — drop the columns that only made sense for those.
ALTER TABLE customer_documents
    DROP COLUMN IF EXISTS verified_at,
    DROP COLUMN IF EXISTS verified_by,
    DROP COLUMN IF EXISTS rejection_reason,
    DROP COLUMN IF EXISTS received_at;

ALTER TABLE lender_documents
    DROP COLUMN IF EXISTS verified_at,
    DROP COLUMN IF EXISTS verified_by,
    DROP COLUMN IF EXISTS rejection_reason,
    DROP COLUMN IF EXISTS received_at;

-- ------------------------------------------------------------
-- 3. companies: the stable borrower identity, split out of customers
-- ------------------------------------------------------------
CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    entity_type entity_type NOT NULL,

    contact_phone TEXT,
    contact_email TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_companies_name_search
ON companies USING gin(name gin_trgm_ops);

-- Every existing customer becomes one company, keeping the same id so
-- deals (see below) can backfill company_id without a join table.
INSERT INTO companies (id, organization_id, name, entity_type, contact_phone,
                        contact_email, created_at, updated_at, created_by,
                        updated_by, deleted_at)
SELECT id, organization_id, name, entity_type, contact_phone,
       contact_email, created_at, updated_at, created_by,
       updated_by, deleted_at
FROM customers;

-- ------------------------------------------------------------
-- 4. deals: what `customers` becomes — one requirement/mandate,
--    now pointing at the company that owns it
-- ------------------------------------------------------------
ALTER TABLE customers RENAME TO deals;

ALTER TABLE deals ADD COLUMN company_id UUID REFERENCES companies(id);
UPDATE deals SET company_id = id;
ALTER TABLE deals ALTER COLUMN company_id SET NOT NULL;

ALTER TABLE deals
    DROP COLUMN name,
    DROP COLUMN entity_type,
    DROP COLUMN contact_phone,
    DROP COLUMN contact_email;

DROP INDEX IF EXISTS idx_customers_org_assigned;
DROP INDEX IF EXISTS idx_customers_org_status;
DROP INDEX IF EXISTS idx_customers_name_search;
DROP INDEX IF EXISTS idx_customers_renewal;

CREATE INDEX idx_deals_company ON deals(company_id);
CREATE INDEX idx_deals_org_assigned ON deals(organization_id, assigned_to);
CREATE INDEX idx_deals_org_status ON deals(organization_id, status);
CREATE INDEX idx_deals_renewal ON deals(renewal_date) WHERE deleted_at IS NULL;

-- ------------------------------------------------------------
-- 5. deal_assignment_history (was customer_assignment_history — its
--    FK already follows the customers->deals rename automatically)
-- ------------------------------------------------------------
ALTER TABLE customer_assignment_history RENAME TO deal_assignment_history;
ALTER TABLE deal_assignment_history RENAME COLUMN customer_id TO deal_id;

DROP INDEX IF EXISTS idx_customer_assignment_history_customer;
CREATE INDEX idx_deal_assignment_history_deal ON deal_assignment_history(deal_id);

-- ------------------------------------------------------------
-- 6. applications: customer_id -> deal_id (FK already follows the
--    customers->deals rename automatically)
-- ------------------------------------------------------------
ALTER TABLE applications RENAME COLUMN customer_id TO deal_id;

DROP INDEX IF EXISTS uq_application_customer_lender;
DROP INDEX IF EXISTS idx_applications_customer;

CREATE UNIQUE INDEX uq_application_deal_lender
ON applications(deal_id, lender_id)
WHERE deleted_at IS NULL
  AND lender_id IS NOT NULL;

CREATE INDEX idx_applications_deal ON applications(deal_id);

-- ------------------------------------------------------------
-- 7. company_documents (was customer_documents) — KYC-style docs
--    belong to the company's identity, not to any one deal, so this
--    FK is explicitly repointed at companies rather than deals.
-- ------------------------------------------------------------
ALTER TABLE customer_documents RENAME TO company_documents;
ALTER TABLE company_documents RENAME COLUMN customer_id TO company_id;

ALTER TABLE company_documents
    DROP CONSTRAINT customer_documents_customer_id_fkey,
    ADD CONSTRAINT company_documents_company_id_fkey
        FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

DROP INDEX IF EXISTS uq_customer_document_checklist;
DROP INDEX IF EXISTS idx_customer_documents_customer;

CREATE UNIQUE INDEX uq_company_document_checklist
ON company_documents(company_id, checklist_item_id);

CREATE INDEX idx_company_documents_company ON company_documents(company_id);

-- ------------------------------------------------------------
-- 8. meetings, tasks, credit_analyses: customer_id -> deal_id
--    (each is about a specific requirement, so it follows the deal)
-- ------------------------------------------------------------
ALTER TABLE meetings RENAME COLUMN customer_id TO deal_id;
DROP INDEX IF EXISTS idx_meetings_customer;
CREATE INDEX idx_meetings_deal ON meetings(deal_id, meeting_at);

ALTER TABLE tasks RENAME COLUMN customer_id TO deal_id;

ALTER TABLE credit_analyses RENAME COLUMN customer_id TO deal_id;
DROP INDEX IF EXISTS idx_credit_analyses_customer;
CREATE INDEX idx_credit_analyses_deal ON credit_analyses(deal_id);

-- ------------------------------------------------------------
-- 9. leads.converted_customer_id -> converted_deal_id
-- ------------------------------------------------------------
ALTER TABLE leads RENAME COLUMN converted_customer_id TO converted_deal_id;

-- ------------------------------------------------------------
-- 10. workspace_settings: V3 added default_product_id (UUID FK) then
--     V4 re-added default_product (TEXT) without ever wiring the FK
--     up — the entity only ever used the TEXT column, so drop the
--     orphaned one.
-- ------------------------------------------------------------
ALTER TABLE workspace_settings DROP COLUMN IF EXISTS default_product_id;
