export const LEAD_STAGES: [string, string, string][] = [
  ['new', 'New', 'var(--dim)'],
  ['contacted', 'Contacted', 'var(--acc)'],
  ['interested', 'Interested', 'var(--amb)'],
  ['qualified', 'Qualified', 'var(--grn)'],
  ['junk', 'Not interested', 'var(--dim)'],
  ['converted', 'Converted', 'var(--grn)'],
];

export const lstg = (id: string) => LEAD_STAGES.find((s) => s[0] === id) || LEAD_STAGES[0];

export const LEAD_PAGE = 50;

export interface Lead {
  id: string;
  name: string;
  phone: string;
  phone2?: string;
  email: string;
  company: string;
  title: string;
  city: string;
  industry: string;
  country?: string;
  website?: string;
  linkedin?: string;
  source: string;
  stage: string;
  assignedTo: string | null;
  nextAt: string | null;
  note: string;
  companyId: string | null;
}

export interface LeadChangeRequest {
  id: string;
  leadId: string;
  by: string;
  status: 'pending' | 'approved' | 'rejected' | 'superseded';
  changes: Record<string, { from: unknown; to: unknown }>;
  reason?: string;
  seen?: boolean;
}