import type { ApiCompany, ApiDeal, ApiUser } from './queries';

const LEGAL_TAIL = /[\s,.]+(private limited|pvt\.? ?ltd\.?|pvt|limited|ltd\.?|llp|inc\.?|& co\.?|and co\.?)\s*$/i;
export const coreName = (n: string) => { let s = n.trim(); for (let i = 0; i < 2; i++) s = s.replace(LEGAL_TAIL, ''); return s; };
export const normName = (n: string | null | undefined) =>
  coreName(String(n ?? '').toLowerCase()).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const mobile = (p: string | null | undefined) => String(p ?? '').replace(/\D/g, '').slice(-10);

export interface Duplicate {
  company: ApiCompany;
  by: 'name' | 'phone';
  holder: 'you' | 'unclaimed' | 'other' | 'none';
  holderName?: string;
}

export function findDuplicate(
  input: { name: string; phone?: string },
  p: { companies: ApiCompany[]; deals: ApiDeal[]; meId?: string; isAdmin: boolean; users?: ApiUser[] },
): Duplicate | null {
  const nm = normName(input.name), ph = mobile(input.phone);
  if (nm.length < 3 && ph.length < 10) return null;
  const byName = nm.length >= 3 ? p.companies.find((c) => normName(c.name) === nm) : undefined;
  const byPhone = !byName && ph.length === 10 ? p.companies.find((c) => mobile(c.contactPhone) === ph) : undefined;
  const company = byName ?? byPhone;
  if (!company) return null;
  const deals = p.deals.filter((d) => d.companyId === company.id);
  const mine = deals.some((d) => d.assignedToId && d.assignedToId === p.meId);
  const other = deals.find((d) => d.assignedToId && d.assignedToId !== p.meId);
  const holder: Duplicate['holder'] = mine ? 'you'
    : other ? 'other'
      : deals.length ? 'unclaimed'
        : p.isAdmin ? 'none' : 'other';
  return {
    company, by: byName ? 'name' : 'phone', holder,
    holderName: holder === 'other' && other ? p.users?.find((u) => u.id === other.assignedToId)?.name : undefined,
  };
}

export const duplicateText = (d: Duplicate) => {
  const same = d.by === 'phone' ? ' (same phone number)' : '';
  switch (d.holder) {
    case 'you': return `Already in your book${same}.`;
    case 'unclaimed': return `Already on record${same} and unclaimed — open it to claim.`;
    case 'none': return `Already on record${same}, with no deal yet.`;
    default: return d.holderName
      ? `Already on record${same}, held by ${d.holderName}.`
      : `Already on record${same}, but not in your book — ask your admin to assign it to you.`;
  }
};
