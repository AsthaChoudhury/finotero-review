export interface Stage {
    id: string;
    name: string;
    short: string;
    c: string;
}

export const STAGES: Stage[] = [
    { id: 'meeting', name: 'Meeting Pending', short: 'Meeting', c: '#6B7684' },
    { id: 'mandate', name: 'Mandate Sign', short: 'Mandate', c: '#3F6E8C' },
    { id: 'docs', name: 'Docs Pending', short: 'Docs', c: '#2C7E9B' },
    { id: 'login', name: 'Login', short: 'Login', c: '#1F8DA3' },
    { id: 'feedback', name: 'Lender Feedback Awaited', short: 'Feedback', c: '#0E8A80' },
    { id: 'queries', name: 'Queries Revert Pending', short: 'Queries', c: '#1E9370' },
    { id: 'pd', name: 'PD Call', short: 'PD Call', c: '#4E9A56' },
    { id: 'legal', name: 'Legal Vet', short: 'Legal', c: '#7C9438' },
    { id: 'sanction', name: 'Sanction Awaited', short: 'Sanction', c: '#9C8420' },
    { id: 'ts', name: 'TS Acceptance Pending', short: 'Term Sheet', c: '#B0770F' },
    { id: 'disbpend', name: 'Disbursement Pending', short: 'Disb Pending', c: '#C06510' },
    { id: 'disbursed', name: 'Disbursed', short: 'Disbursed', c: '#B7860B' },
];

export const PARKED: Stage[] = [
    { id: 'hold', name: 'Hold', short: 'Hold', c: '#8A7B5C' },
    { id: 'rejected', name: 'Rejected', short: 'Rejected', c: '#B23B3B' },
    { id: 'custrej', name: 'Customer Rejected', short: 'Cust Rej', c: '#8B4A70' },
];

export const ALL_STAGES: Stage[] = [...STAGES, ...PARKED];

export const stg = (id: string): Stage =>
    ALL_STAGES.find((s) => s.id === id) || STAGES[0];

export const isParked = (id: string) => PARKED.some((s) => s.id === id);
export const isSettled = (id: string) => id === 'disbursed' || isParked(id);

export interface MandateState {
    id: string;
    n: string;
    s: string;
    c: string;
    manual?: boolean;
}

export const MANDATE_ST: MandateState[] = [
    { id: 'pending', n: 'Pending', s: 'Pending', c: '#B0770F', manual: true },
    { id: 'drafted', n: 'Drafted — approved, not sent', s: 'Drafted', c: '#6B7684' },
    { id: 'sent', n: 'Sent to customer', s: 'Sent', c: '#3F6E8C', manual: true },
    { id: 'signed', n: 'Signed', s: 'Signed', c: '#0E8A80', manual: true },
];

export interface DocState {
    id: string;
    n: string;
    c: string;
}

export const DOC_STATES: DocState[] = [
    { id: 'pending', n: 'Pending from customer', c: '#B0770F' },
    { id: 'received', n: 'Received', c: '#0E8A80' },
    { id: 'sent', n: 'Sent to lender', c: '#4E9A56' },
    { id: 'query', n: 'Query raised', c: '#C0433F' },
];

export const REN_ST = ['Due', 'Under discussion', 'Applied', 'Renewed', 'Dropped'];

export const CADENCE: [string, string, number][] = [
    ['3day', 'Every 3 days', 3], ['weekly', 'Weekly', 7],
    ['fortnight', 'Fortnightly', 14], ['monthly', 'Monthly', 30], ['off', 'Off', 0],
];
export const cadenceOf = (c: { cadence?: string }): { days: number; why: string; key: string } => {
    const k = c.cadence || 'off';
    if (k === 'off') return { days: 0, why: 'switched off', key: k };
    const hit = CADENCE.find((x) => x[0] === k);
    return { days: hit ? hit[2] : 7, why: 'set by you', key: k };
};

export const MAND_TRIG = ['disbursement', 'sanction'];
export const MAND_EXCL = ['Non-exclusive', 'Exclusive'];

export const guessPhone = (c: { name?: string; remarks?: string }): string => {
    const hay = String(c.name || '') + ' ' + String(c.remarks || '');
    const hit = hay.match(/(?:^|[^0-9])((?:\+?91[- ]?)?[6-9]\d{9})(?![0-9])/);
    return hit ? hit[1].replace(/[^0-9]/g, '').slice(-10) : '';
};

export const PRODUCTS = [
    'TL', 'WCDL', 'SID', 'PID', 'PID/SID', 'VFS', 'Treds', 'NF',
    'Equity', 'Leasing', 'Export Financing', 'Import Financing', 'Trade', 'LAP',
].sort();

export const ENTITY_TYPE_LABELS: Record<string, string> = {
    sole_proprietorship: 'Sole Proprietorship',
    private_limited_company: 'Private Limited Company',
    partnership_firm_llp: 'Partnership Firm/LLP',
};

export const fmtA = (v: number | null | undefined): string => {
    const n = Number(v);
    if (v == null || (v as unknown as string) === '' || isNaN(n) || n === 0) return '—';
    return (Number.isInteger(n) ? n : n.toFixed(2)).toLocaleString('en-IN');
};

export const fmtD = (s: string | null | undefined): string => {
    if (!s) return '—';
    const d = new Date(s);
    if (isNaN(d.getTime())) return '—';
    return String(d.getDate()).padStart(2, '0') + ' ' + d.toLocaleString('en', { month: 'short' });
};
export interface Phase { name: string; c: string; stages: string[] }
export const PHASES: Phase[] = [
  { name: 'Groundwork', c: '#2C7E9B', stages: ['meeting', 'mandate', 'docs'] },
  { name: 'With lenders', c: '#0E8A80', stages: ['login', 'feedback', 'queries', 'pd', 'legal'] },
  { name: 'Decision zone', c: '#9C8420', stages: ['sanction', 'ts'] },
  { name: 'Money', c: '#A9741A', stages: ['disbpend'] },
];
