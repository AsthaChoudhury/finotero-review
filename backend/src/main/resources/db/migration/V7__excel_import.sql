-- ============================================================
-- FINOTERO V7
-- Excel import staging: lender name aliases + import batches/rows.
-- ============================================================

-- ------------------------------------------------------------
-- lender_aliases: spelling variants ('LHC', 'LightHC', 'abc-treds')
-- that all resolve to the same lender. Grows as imports confirm them.
-- ------------------------------------------------------------
CREATE TABLE lender_aliases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    lender_id UUID NOT NULL
        REFERENCES lenders(id)
        ON DELETE CASCADE,

    alias TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID REFERENCES users(id)
);

CREATE UNIQUE INDEX uq_lender_aliases_org_alias
ON lender_aliases(organization_id, lower(alias));

CREATE INDEX idx_lender_aliases_lender ON lender_aliases(lender_id);

-- ------------------------------------------------------------
-- import_batches: one per uploaded workbook
-- ------------------------------------------------------------
CREATE TABLE import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    source_filename TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN ('PENDING_REVIEW', 'COMMITTED', 'DISCARDED')),

    total_rows INTEGER NOT NULL DEFAULT 0,
    ready_rows INTEGER NOT NULL DEFAULT 0,
    review_rows INTEGER NOT NULL DEFAULT 0,
    error_rows INTEGER NOT NULL DEFAULT 0,
    created_rows INTEGER NOT NULL DEFAULT 0,
    skipped_rows INTEGER NOT NULL DEFAULT 0,

    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    committed_at TIMESTAMPTZ
);

CREATE INDEX idx_import_batches_org ON import_batches(organization_id, created_at);

-- ------------------------------------------------------------
-- import_rows: one per source spreadsheet row, staged for review
-- ------------------------------------------------------------
CREATE TABLE import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    batch_id UUID NOT NULL
        REFERENCES import_batches(id)
        ON DELETE CASCADE,

    sheet_name TEXT NOT NULL,
    row_number INTEGER NOT NULL,

    raw_json JSONB NOT NULL,

    company_name_raw TEXT,
    matched_company_id UUID REFERENCES companies(id),

    deal_group_key TEXT,
    matched_deal_id UUID REFERENCES deals(id),

    lender_raw TEXT,
    matched_lender_id UUID REFERENCES lenders(id),

    product_raw TEXT,
    matched_product_id UUID REFERENCES products(id),

    status_raw TEXT,
    mapped_status TEXT,

    amount_requested NUMERIC(18,2),
    logged_amount NUMERIC(18,2),
    sanctioned_amount NUMERIC(18,2),

    login_date DATE,
    outcome_date DATE,
    renewal_date DATE,

    next_action TEXT,
    next_action_date DATE,

    remarks TEXT,
    remarks_lender TEXT,

    assigned_raw TEXT,
    matched_assigned_user_id UUID REFERENCES users(id),

    referred_by_raw TEXT,

    row_status TEXT NOT NULL DEFAULT 'READY'
        CHECK (row_status IN ('READY', 'NEEDS_REVIEW', 'ERROR')),

    issues_json JSONB,
    resolution_json JSONB,

    created_deal_id UUID REFERENCES deals(id),
    created_application_id UUID REFERENCES applications(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_import_rows_batch ON import_rows(batch_id);
CREATE INDEX idx_import_rows_batch_status ON import_rows(batch_id, row_status);
