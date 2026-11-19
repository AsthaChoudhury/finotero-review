-- Messages drafted in the app and handed to the user's own WhatsApp or mail
-- client (wa.me / mail compose links). Nothing is sent from the server: a row
-- records what was drafted, for whom, on which channel. If a server-side
-- sender (WhatsApp Business / email API) is added later, it would send these
-- same rows and fill in a delivery status.
CREATE TABLE communications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    company_id UUID REFERENCES companies(id),
    deal_id UUID REFERENCES deals(id),
    application_id UUID REFERENCES applications(id),
    lender_id UUID REFERENCES lenders(id),

    channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'email')),

    -- docs | status | nudge | file_to_lender | lender_status | mandate | mandate_forward | other
    kind TEXT NOT NULL,

    recipient TEXT,
    subject TEXT,
    body TEXT NOT NULL,

    created_by UUID NOT NULL
        REFERENCES users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_communications_company ON communications(company_id, created_at DESC);
CREATE INDEX idx_communications_org ON communications(organization_id, created_at DESC);
