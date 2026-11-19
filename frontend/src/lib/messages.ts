import { fmtA, isSettled, stg } from '../types/pipeline';
import type { ApiApplication, ApiCompany, ApiDeal, ApiLender } from './queries';

export type MessageKind = 'docs' | 'status' | 'nudge' | 'file_to_lender' | 'lender_status' | 'mandate' | 'mandate_forward' | 'other';
export interface Draft { subject: string; body: string }

const rupees = (n: number | null | undefined) => (n ? `₹${fmtA(n)}` : '');
const bullets = (items: string[], mark = '•') => items.map((x) => `  ${mark}  ${x}`).join('\n');

export interface CustomerContext {
  company: Pick<ApiCompany, 'name'>;
  deal?: Pick<ApiDeal, 'amountRequested' | 'driveFolderUrl'> | null;
  productName?: string;
  apps: ApiApplication[];
  docsOwed: string[];
}

export const customerDocs = ({ company, deal, docsOwed }: CustomerContext): Draft => ({
  subject: `Documents pending — ${company.name}`,
  body: `Hi ${company.name} team,\n\nTo move your file forward we still need:\n\n`
    + (docsOwed.length ? docsOwed.slice(0, 15).map((x) => `• ${x}`).join('\n') : '• (nothing pending — well done)')
    + (deal?.driveFolderUrl
      ? `\n\nPlease add each document to its matching folder here:\n${deal.driveFolderUrl}\n\nThank you.`
      : '\n\nPlease share whenever convenient. Thank you.'),
});

export const customerStatus = ({ company, deal, productName, apps }: CustomerContext): Draft => {
  const live = apps.filter((a) => !isSettled(a.status));
  const amt = rupees(deal?.amountRequested);
  return {
    subject: `Status update — ${company.name}`,
    body: `Hi ${company.name} team,\n\nQuick update on your ${productName || 'facility'}${amt ? ` requirement of ${amt}` : ''}:\n\n`
      + (live.length
        ? live.slice(0, 8).map((a) => `• ${a.lenderName || 'Lender'} — ${stg(a.status).name}${a.sanctionedAmount ? ` (${rupees(a.sanctionedAmount)})` : ''}`).join('\n')
        : '• We are lining up lenders and will revert shortly.')
      + '\n\nHappy to walk you through any of these.',
  };
};

export const customerNudge = ({ company, apps }: CustomerContext): Draft => {
  const next = apps.find((a) => !isSettled(a.status) && a.nextAction);
  return {
    subject: `Following up — ${company.name}`,
    body: `Hi ${company.name} team,\n\nFollowing up on your file${next ? ` — pending from our side: ${next.nextAction}` : ''}. `
      + 'Could you share an update when you get a moment?\n\nThank you.',
  };
};

export const customerDraft = (kind: 'docs' | 'status' | 'nudge', ctx: CustomerContext): Draft =>
  kind === 'docs' ? customerDocs(ctx) : kind === 'status' ? customerStatus(ctx) : customerNudge(ctx);

export const fileToLender = (p: {
  company: Pick<ApiCompany, 'name'>; deal: Pick<ApiDeal, 'amountRequested' | 'driveFolderUrl'>; productName?: string;
  docsInHand: string[];
}): Draft => ({
  subject: `Proposal — ${p.company.name}${p.productName ? ` | ${p.productName}` : ''}${p.deal.amountRequested ? ` | ${rupees(p.deal.amountRequested)}` : ''}`,
  body: `Dear Sir/Madam,\n\nSharing the file of ${p.company.name} for your consideration.\n\n`
    + `Requirement: ${rupees(p.deal.amountRequested) || '—'}\nProduct: ${p.productName || '—'}\n\n`
    + `Documents enclosed:\n${p.docsInHand.length ? bullets(p.docsInHand) : '  (attached)'}\n\n`
    + (p.deal.driveFolderUrl ? `Drive folder: ${p.deal.driveFolderUrl}\n\n` : '')
    + 'Regards',
});

export const lenderStatus = (p: { company: Pick<ApiCompany, 'name'>; app: ApiApplication | undefined }): Draft => {
  const a = p.app;
  const lines = a ? [
    `Current stage on our end: ${stg(a.status).name}`,
    a.loggedAmount ? `Requirement: ${rupees(a.loggedAmount)}` : '',
    a.sanctionedAmount ? `Sanctioned: ${rupees(a.sanctionedAmount)}` : '',
    a.nextAction ? `Pending from our side: ${a.nextAction}` : '',
  ].filter(Boolean) : [];
  return {
    subject: `Status update — ${p.company.name}${a?.lenderName ? ` | ${a.lenderName}` : ''}`,
    body: `Dear Sir/Madam,\n\nChecking in on ${p.company.name}${a?.productName ? ` — ${a.productName}` : ''}:\n\n`
      + (lines.length ? `${bullets(lines)}\n` : '')
      + '\nCould you share where this stands, and if anything further is needed from us?\n\nRegards',
  };
};

export const mandateLetter = (p: {
  company: Pick<ApiCompany, 'name'>;
  deal: Pick<ApiDeal, 'amountRequested' | 'mandateExclusive' | 'mandateFeePct' | 'mandateTrigger' | 'mandateMinFee' | 'mandateValidityMonths'>;
  productName?: string; date?: Date;
}): string => {
  const { company: c, deal: d } = p;
  const dt = (p.date ?? new Date()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return 'MANDATE LETTER\n'
    + `Date: ${dt}\n\n`
    + `To,\nThe Board of Directors / Proprietor\n${c.name}\n\n`
    + `Subject: Mandate for arranging debt / financial facilities${d.amountRequested ? ` of approximately ${rupees(d.amountRequested)}` : ''}\n\n`
    + 'Dear Sir/Madam,\n\n'
    + `This letter records the terms on which you appoint us as your ${d.mandateExclusive === 'Exclusive' ? 'exclusive' : 'non-exclusive'} arranger for the above requirement${p.productName ? ` (${p.productName})` : ''}.\n\n`
    + '1. SCOPE\nWe will identify suitable lenders/investors, prepare and present your proposal, coordinate due diligence and queries, and assist through sanction, documentation and disbursement.\n\n'
    + `2. SUCCESS FEE\nA success fee of ${d.mandateFeePct ?? '___'}% (plus applicable taxes) of the facility amount, payable on ${d.mandateTrigger === 'sanction' ? 'acceptance of sanction / term sheet' : 'each disbursement, per tranche'}.`
    + (d.mandateMinFee ? `\nSubject to a minimum fee of ${rupees(d.mandateMinFee)}.` : '') + '\n\n'
    + `3. VALIDITY\nThis mandate is valid for ${d.mandateValidityMonths ?? '___'} months from the date of signing and continues to apply to any facility sanctioned by a lender introduced by us within 12 months of introduction.\n\n`
    + '4. NON-CIRCUMVENTION\nYou agree not to approach, directly or through any other intermediary, any lender introduced by us for this requirement during the validity period; the success fee remains payable if such a facility is availed.\n\n'
    + '5. COSTS\nOut-of-pocket costs (valuation, legal, rating, stamping) are to your account and are separate from our fee.\n\n'
    + 'Kindly sign and return a copy of this letter as your acceptance.\n\n'
    + `For ______________________\n(Arranger)\n\nAccepted and agreed:\nFor ${c.name}\n\nName: ______________  Designation: ______________  Date: ______________`;
};

export const mandateEmail = (p: { company: Pick<ApiCompany, 'name'>; letter: string }): Draft => ({
  subject: `Mandate letter — ${p.company.name}`,
  body: p.letter,
});

export const mandateForward = (p: {
  company: Pick<ApiCompany, 'name'>; deal: Pick<ApiDeal, 'amountRequested'>; productName?: string;
  lenders: string[]; letter: string | null;
}): Draft => ({
  subject: `Signed mandate — ${p.company.name}`,
  body: `Dear Sir/Madam,\n\nSharing the signed mandate for ${p.company.name}.\n\n`
    + `Requirement: ${rupees(p.deal.amountRequested) || '—'}\nProduct: ${p.productName || '—'}\nLenders in play: ${p.lenders.join(', ') || '—'}\n\n`
    + `${p.letter || '(signed mandate attached)'}\n\nRegards`,
});

export const lenderEmails = (apps: ApiApplication[], lenders: ApiLender[]) =>
  [...new Set(apps.filter((a) => !isSettled(a.status))
    .map((a) => lenders.find((l) => l.id === a.lenderId)?.email).filter(Boolean) as string[])];
