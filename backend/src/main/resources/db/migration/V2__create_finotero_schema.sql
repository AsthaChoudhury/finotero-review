-- ============================================================
-- FINOTERO V2
-- Core production database schema
-- ============================================================

-- ============================================================
-- ENUMS
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TYPE user_role AS ENUM (
    'ADMIN',
    'AGENT'
);

CREATE TYPE entity_type AS ENUM (
    'INDIVIDUAL',
    'COMPANY'
);

CREATE TYPE lender_agreement_status AS ENUM (
    'DRAFT',
    'SENT',
    'APPROVED',
    'LIVE',
    'EXPIRED'
);

CREATE TYPE application_status AS ENUM (
    'MEETING',
    'MANDATE',
    'DOCS',
    'LOGIN',
    'FEEDBACK',
    'QUERIES',
    'PD',
    'LEGAL',
    'SANCTION',
    'TS',
    'DISBPEND',
    'DISBURSED',
    'HOLD',
    'REJECTED',
    'CUSTREJ'
);

CREATE TYPE document_status AS ENUM (
    'PENDING',
    'RECEIVED',
    'VERIFIED',
    'REJECTED'
);

CREATE TYPE document_source AS ENUM (
    'DRIVE',
    'EMAIL',
    'UPLOAD',
    'MANUAL'
);

CREATE TYPE lead_stage AS ENUM (
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'QUALIFIED',
    'JUNK',
    'CONVERTED'
);

CREATE TYPE change_request_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);

CREATE TYPE task_status AS ENUM (
    'TODO',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
);

CREATE TYPE task_priority AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH'
);

CREATE TYPE integration_source AS ENUM (
    'GOOGLE_DRIVE',
    'GOOGLE_MAIL'
);


-- ============================================================
-- ORGANIZATIONS
-- ============================================================

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);


-- ============================================================
-- USERS
-- ============================================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    username TEXT NOT NULL,

    role user_role NOT NULL DEFAULT 'AGENT',

    password_hash TEXT NOT NULL,

    must_change_password BOOLEAN NOT NULL DEFAULT TRUE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    last_seen_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_users_org_username
ON users (organization_id, lower(username))
WHERE deleted_at IS NULL;


-- ============================================================
-- USER SESSIONS
-- ============================================================

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    refresh_token_hash TEXT NOT NULL,

    expires_at TIMESTAMPTZ NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    revoked_at TIMESTAMPTZ,

    ip_address INET,
    user_agent TEXT
);

CREATE INDEX idx_user_sessions_user
ON user_sessions(user_id);

CREATE INDEX idx_user_sessions_expires
ON user_sessions(expires_at);


-- ============================================================
-- WORKSPACE SETTINGS
-- ============================================================

CREATE TABLE workspace_settings (
    organization_id UUID PRIMARY KEY
        REFERENCES organizations(id)
        ON DELETE CASCADE,

    default_product TEXT,

    data_version INTEGER NOT NULL DEFAULT 1,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================
-- PRODUCTS
-- ============================================================

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    code TEXT NOT NULL,

    name TEXT NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_products_org_code
ON products(organization_id, lower(code))
WHERE is_active = TRUE;


-- ============================================================
-- LENDERS
-- ============================================================

CREATE TABLE lenders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    spoc_name TEXT,
    spoc_email TEXT,

    payout_percentage NUMERIC(6,3),

    agreement_status lender_agreement_status
        NOT NULL DEFAULT 'DRAFT',

    agreement_text TEXT,
    agreement_date DATE,
    agreement_valid_until DATE,

    approved_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    live_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_lenders_org_name
ON lenders(organization_id, lower(name))
WHERE deleted_at IS NULL;


-- ============================================================
-- CUSTOMERS
-- ============================================================

CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    entity_type entity_type NOT NULL,

    existing_lender_id UUID
        REFERENCES lenders(id),

    amount_requested NUMERIC(18,2),

    product_id UUID
        REFERENCES products(id),

    referrer TEXT,

    contact_phone TEXT,
    contact_email TEXT,

    renewal_date DATE,

    remarks TEXT,

    drive_folder_id TEXT,
    drive_folder_url TEXT,

    assigned_to UUID
        REFERENCES users(id),

    assigned_at TIMESTAMPTZ,
    assigned_by UUID
        REFERENCES users(id),

    mandate_date DATE,

    status TEXT,

    version BIGINT NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_customers_org_assigned
ON customers(organization_id, assigned_to);

CREATE INDEX idx_customers_org_status
ON customers(organization_id, status);

CREATE INDEX idx_customers_name_search
ON customers USING gin(name gin_trgm_ops);


-- ============================================================
-- CUSTOMER ASSIGNMENT HISTORY
-- ============================================================

CREATE TABLE customer_assignment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    customer_id UUID NOT NULL
        REFERENCES customers(id)
        ON DELETE CASCADE,

    assigned_to UUID
        REFERENCES users(id),

    assigned_by UUID NOT NULL
        REFERENCES users(id),

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_customer_assignment_history_customer
ON customer_assignment_history(customer_id);


-- ============================================================
-- APPLICATIONS
-- ============================================================

CREATE TABLE applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    customer_id UUID NOT NULL
        REFERENCES customers(id),

    lender_id UUID
        REFERENCES lenders(id),

    product_id UUID
        REFERENCES products(id),

    status application_status NOT NULL,

    stage_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    login_date DATE,

    logged_amount NUMERIC(18,2),
    sanctioned_amount NUMERIC(18,2),

    outcome_date DATE,

    lender_remarks TEXT,

    next_action TEXT,
    next_action_date DATE,

    snooze_until TIMESTAMPTZ,

    version BIGINT NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_application_customer_lender
ON applications(customer_id, lender_id)
WHERE deleted_at IS NULL
  AND lender_id IS NOT NULL;

CREATE INDEX idx_applications_org_status
ON applications(organization_id, status);

CREATE INDEX idx_applications_customer
ON applications(customer_id);

CREATE INDEX idx_applications_lender
ON applications(lender_id);


-- ============================================================
-- APPLICATION STAGE HISTORY
-- ============================================================

CREATE TABLE application_stage_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    application_id UUID NOT NULL
        REFERENCES applications(id)
        ON DELETE CASCADE,

    from_status application_status,

    to_status application_status NOT NULL,

    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    changed_by UUID NOT NULL
        REFERENCES users(id),

    reason TEXT
);

CREATE INDEX idx_application_stage_history_application
ON application_stage_history(application_id, changed_at);


-- ============================================================
-- DOCUMENT CHECKLIST
-- ============================================================

CREATE TABLE doc_checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    entity_type entity_type NOT NULL,

    category TEXT,

    doc_name TEXT NOT NULL,

    sort_order INTEGER NOT NULL DEFAULT 0,

    is_required BOOLEAN NOT NULL DEFAULT TRUE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id)
);

CREATE UNIQUE INDEX uq_doc_checklist_name
ON doc_checklist_items(
    organization_id,
    entity_type,
    lower(doc_name)
)
WHERE is_active = TRUE;


-- ============================================================
-- CUSTOMER DOCUMENTS
-- ============================================================

CREATE TABLE customer_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    customer_id UUID NOT NULL
        REFERENCES customers(id)
        ON DELETE CASCADE,

    checklist_item_id UUID NOT NULL
        REFERENCES doc_checklist_items(id),

    status document_status NOT NULL DEFAULT 'PENDING',

    source document_source,

    drive_file_id TEXT,
    drive_file_url TEXT,

    received_at TIMESTAMPTZ,

    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES users(id),

    rejection_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    updated_by UUID REFERENCES users(id)
);

CREATE UNIQUE INDEX uq_customer_document_checklist
ON customer_documents(customer_id, checklist_item_id);

CREATE INDEX idx_customer_documents_customer
ON customer_documents(customer_id);


-- ============================================================
-- LENDER DOCUMENTS
-- ============================================================

CREATE TABLE lender_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    lender_id UUID NOT NULL
        REFERENCES lenders(id)
        ON DELETE CASCADE,

    checklist_item_id UUID NOT NULL
        REFERENCES doc_checklist_items(id),

    status document_status NOT NULL DEFAULT 'PENDING',

    source document_source,

    drive_file_id TEXT,
    drive_file_url TEXT,

    received_at TIMESTAMPTZ,

    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES users(id),

    rejection_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    updated_by UUID REFERENCES users(id)
);

CREATE UNIQUE INDEX uq_lender_document_checklist
ON lender_documents(lender_id, checklist_item_id);


-- ============================================================
-- MEETINGS
-- ============================================================

CREATE TABLE meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    customer_id UUID NOT NULL
        REFERENCES customers(id),

    lender_id UUID NOT NULL
        REFERENCES lenders(id),

    meeting_at TIMESTAMPTZ NOT NULL,

    kind TEXT,

    title TEXT,

    note TEXT,

    created_by UUID NOT NULL
        REFERENCES users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_meetings_customer
ON meetings(customer_id, meeting_at);

CREATE INDEX idx_meetings_lender
ON meetings(lender_id, meeting_at);


-- ============================================================
-- LEADS
-- ============================================================

CREATE TABLE leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    company_name TEXT,

    phone TEXT,
    email TEXT,

    source TEXT,

    product_id UUID
        REFERENCES products(id),

    stage lead_stage NOT NULL DEFAULT 'NEW',

    assigned_to UUID
        REFERENCES users(id),

    assigned_at TIMESTAMPTZ,
    assigned_by UUID
        REFERENCES users(id),

    note TEXT,

    next_at TIMESTAMPTZ,

    converted_customer_id UUID
        REFERENCES customers(id),

    version BIGINT NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_leads_org_assigned
ON leads(organization_id, assigned_to);

CREATE INDEX idx_leads_org_stage
ON leads(organization_id, stage);

CREATE INDEX idx_leads_name_search
ON leads USING gin(name gin_trgm_ops);


-- ============================================================
-- LEAD ASSIGNMENT HISTORY
-- ============================================================

CREATE TABLE lead_assignment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    lead_id UUID NOT NULL
        REFERENCES leads(id)
        ON DELETE CASCADE,

    assigned_to UUID
        REFERENCES users(id),

    assigned_by UUID NOT NULL
        REFERENCES users(id),

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================
-- LEAD CHANGE REQUESTS
-- ============================================================

CREATE TABLE lead_change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    lead_id UUID NOT NULL
        REFERENCES leads(id)
        ON DELETE CASCADE,

    requested_by UUID NOT NULL
        REFERENCES users(id),

    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    changes JSONB NOT NULL,

    reason TEXT,

    status change_request_status
        NOT NULL DEFAULT 'PENDING',

    decided_by UUID
        REFERENCES users(id),

    decided_at TIMESTAMPTZ
);


-- ============================================================
-- TASKS
-- ============================================================

CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    title TEXT NOT NULL,

    description TEXT,

    assigned_to UUID NOT NULL
        REFERENCES users(id),

    created_by UUID NOT NULL
        REFERENCES users(id),

    customer_id UUID
        REFERENCES customers(id),

    lead_id UUID
        REFERENCES leads(id),

    application_id UUID
        REFERENCES applications(id),

    status task_status NOT NULL DEFAULT 'TODO',

    priority task_priority NOT NULL DEFAULT 'MEDIUM',

    due_at TIMESTAMPTZ,

    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);


-- ============================================================
-- CREDIT ANALYSES
-- ============================================================

CREATE TABLE credit_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    name TEXT NOT NULL,

    customer_id UUID
        REFERENCES customers(id),

    parsed_data JSONB,
    computed JSONB,
    insights JSONB,
    full_report JSONB,

    bad_count INTEGER NOT NULL DEFAULT 0,
    warn_count INTEGER NOT NULL DEFAULT 0,

    created_by UUID NOT NULL
        REFERENCES users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_credit_analyses_customer
ON credit_analyses(customer_id);


-- ============================================================
-- INTEGRATIONS
-- ============================================================

CREATE TABLE user_integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    user_id UUID
        REFERENCES users(id),

    source integration_source NOT NULL,

    provider_account_id TEXT,

    connected BOOLEAN NOT NULL DEFAULT FALSE,

    scopes TEXT[],

    token_expires_at TIMESTAMPTZ,

    secret_reference TEXT,

    last_synced_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_user_integrations
ON user_integrations(
    organization_id,
    COALESCE(
        user_id,
        '00000000-0000-0000-0000-000000000000'::uuid
    ),
    source
);


-- ============================================================
-- AUDIT LOG
-- ============================================================

CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    user_id UUID
        REFERENCES users(id),

    entity_type TEXT NOT NULL,

    entity_id UUID NOT NULL,

    action TEXT NOT NULL,

    old_values JSONB,

    new_values JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    ip_address INET,

    user_agent TEXT
);

CREATE INDEX idx_audit_logs_entity
ON audit_logs(entity_type, entity_id, created_at);

CREATE INDEX idx_audit_logs_org_time
ON audit_logs(organization_id, created_at);


-- ============================================================
-- COMMON INDEXES
-- ============================================================

CREATE INDEX idx_applications_next_action
ON applications(next_action_date)
WHERE deleted_at IS NULL;

CREATE INDEX idx_customers_renewal
ON customers(renewal_date)
WHERE deleted_at IS NULL;

CREATE INDEX idx_leads_next_action
ON leads(next_at)
WHERE deleted_at IS NULL;