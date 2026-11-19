export const LENDER_DOCS = [
  'DSA / Channel Partner Agreement',
  'Payout & Commission Grid',
  'Empanelment Certificate',
  'Firm PAN & GST',
  'Cancelled Cheque — payout account',
  'Product & Policy Note',
  'Login Portal Access Note',
];

export interface DocRecord {
  st: string;
  src: string;
  link: string;
  at: string;
}

export const emptyDocRecord = (): DocRecord => ({ st: 'pending', src: '', link: '', at: '' });

export const ENTITY_TYPES = ['Sole Proprietorship', 'Private Limited Company', 'Partnership Firm/LLP'] as const;
export type EntityType = typeof ENTITY_TYPES[number];
export const DEFAULT_ENTITY_TYPE: EntityType = 'Private Limited Company';

export type ChecklistCategories = Record<string, string[]>;

export const DOC_SETS: Record<EntityType, ChecklistCategories> = {
  'Sole Proprietorship': {
    'Company KYC': ['Self-Declaration form (Must be on Company Letterhead)', 'Cancelled cheque — company name, Current A/C, name printed on cheque', 'Self-attested GST certificate — 3-page PDF (Not applicable for Non-GST / Agro suppliers)', 'Self-attested MSME / Udyam certificate with Annexure'],
    "Promoter's KYC": ['Self-attested Aadhaar card — front & back', 'Self-attested PAN card', 'Passport-size colour photograph'],
    'Additional Docs': ['Latest GSTR-3B (last 12 months)', 'Latest 1-year Bank Statement', 'Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR + Audit Report (CA attested)'],
    'For Factoring — Additional Required': ['1 sample Purchase Order (PO)', '1 sample Invoice copy', 'Debtor Ledger'],
  },
  'Private Limited Company': {
    'Company KYC': ['Self-attested COI (Certificate of Incorporation)', 'Self-attested MOA (Memorandum of Association)', 'Self-attested AOA (Articles of Association)', 'Self-attested Company PAN card', 'Cancelled cheque — company name, Current A/C, name printed on cheque', 'Self-attested GST certificate (3-page PDF)', 'Self-attested MSME / Udyam certificate with Annexure (Applicable if turnover < Rs 500 Cr)'],
    'Promoter/Director KYC — All Directors': ['Self-attested Aadhaar card (front & back) — all Directors', 'Self-attested PAN card — all Directors + stakeholders with 10% or more shareholding', 'Latest Shareholding Pattern & List of Directors (On letterhead, CA-certified, not older than 30 days)', 'Passport-size colour photographs — all Directors'],
    'Additional Docs': ['Latest GSTR-3B (last 12 months)', 'Latest 1-year Bank Statement', 'Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR (CA attested)'],
    'For Factoring — Additional Required': ['1 sample Purchase Order (PO)', '1 sample Invoice copy', 'Debtor Ledger'],
  },
  'Partnership Firm/LLP': {
    'Company KYC': ['Partnership Deed — notarised, with chain of deed', 'Self-attested Company PAN card', 'Cancelled cheque — company name, Current A/C, name printed on cheque', 'Self-attested GST certificate (3-page PDF) (Not applicable for Non-GST / Agro suppliers)', 'Self-attested MSME / Udyam certificate with Annexure', 'COI (Certificate of Incorporation) — LLP only, additional requirement'],
    'Partner KYC — All Partners': ['Self-attested Aadhaar card (front & back) — all Partners', 'Self-attested PAN card — all Partners', 'Passport-size colour photographs — all Partners'],
    'Additional Docs': ['Latest GSTR-3B (last 12 months)', 'Latest 1-year Bank Statement', 'Latest 2-year Audited Financials — Balance Sheet + P&L + 3CB & 3CD / 3CA + COI + ITR (CA attested)'],
    'For Factoring — Additional Required': ['1 sample Purchase Order (PO)', '1 sample Invoice copy', 'Debtor Ledger'],
  },
};

export const entityCats = (et: string, overrides?: Partial<Record<EntityType, ChecklistCategories>>): ChecklistCategories =>
  overrides?.[et as EntityType] || DOC_SETS[et as EntityType] || DOC_SETS[DEFAULT_ENTITY_TYPE];

export const entityChecklist = (et: string, overrides?: Partial<Record<EntityType, ChecklistCategories>>): string[] =>
  Object.values(entityCats(et, overrides)).flat();
