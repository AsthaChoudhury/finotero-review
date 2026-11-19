-- ------------------------------------------------------------
-- 1. disbursements: money released against a file, one row per tranche.
--    Until now every screen counted a Disbursed file's sanctioned amount
--    as "disbursed", which is wrong for part-disbursed loans.
-- ------------------------------------------------------------
CREATE TABLE disbursements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id),

    application_id UUID NOT NULL
        REFERENCES applications(id),

    disbursed_on DATE NOT NULL,

    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),

    -- UTR / bank reference
    reference TEXT,

    created_by UUID NOT NULL
        REFERENCES users(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_disbursements_org ON disbursements(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_disbursements_application ON disbursements(application_id) WHERE deleted_at IS NULL;

-- ------------------------------------------------------------
-- 2. meetings: the schedule holds calls, visits and plain to-dos as well
--    as lender meetings (kind = meeting | call | visit | task), and many
--    aren't tied to a deal or a lender at all. Both links become optional.
-- ------------------------------------------------------------
ALTER TABLE meetings ALTER COLUMN deal_id DROP NOT NULL;
ALTER TABLE meetings ALTER COLUMN lender_id DROP NOT NULL;
ALTER TABLE meetings ADD COLUMN link TEXT;

CREATE INDEX idx_meetings_org_at ON meetings(organization_id, meeting_at) WHERE deleted_at IS NULL;

-- ------------------------------------------------------------
-- 3. workspace_settings: the reminder settings the original app kept in
--    S.remPushDays / S.remDefaultWin.
-- ------------------------------------------------------------
ALTER TABLE workspace_settings
    ADD COLUMN rem_push_days INTEGER NOT NULL DEFAULT 3 CHECK (rem_push_days BETWEEN 1 AND 90),
    ADD COLUMN rem_default_win TEXT NOT NULL DEFAULT 'now' CHECK (rem_default_win IN ('now', '3d', '1w', 'all'));
