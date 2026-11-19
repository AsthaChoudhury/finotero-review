-- Lists are filtered by organisation and by the agent a record is assigned
-- to; these columns had no index, so those queries scanned whole tables.
CREATE INDEX IF NOT EXISTS idx_companies_organization_id ON companies (organization_id);
CREATE INDEX IF NOT EXISTS idx_credit_analyses_organization_id ON credit_analyses (organization_id);
CREATE INDEX IF NOT EXISTS idx_tasks_organization_id ON tasks (organization_id);

CREATE INDEX IF NOT EXISTS idx_deals_assigned_to ON deals (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads (assigned_to);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to);

CREATE INDEX IF NOT EXISTS idx_communications_deal_id ON communications (deal_id);
CREATE INDEX IF NOT EXISTS idx_lead_change_requests_lead_id ON lead_change_requests (lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_assignment_history_lead_id ON lead_assignment_history (lead_id);
