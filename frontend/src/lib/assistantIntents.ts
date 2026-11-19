import type { Company } from '../types/company';
import type { Deal, Application, Disbursement } from '../types/deal';
import type { Lender } from '../types/lender';
import { fuzzyFind, fuzzyFindBoth, parseWhen, type WhenResult } from './assistantParsing';
import type { EntityHit } from './fuzzySearch';
import { entityChecklist } from '../types/documents';
import { ENTITY_TYPE_LABELS } from '../types/company';
import type { DocRecord } from '../types/documents';
import { exportBookCsv } from './exportCsv';

const isSettled = (status: string) => status === 'disbursed' || ['hold', 'rejected', 'custrej'].includes(status);
const reEsc = (s: string) => String(s ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const escapeHtml = (s: string | number | null | undefined) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const esc = escapeHtml;
const digits = (s: string) => String(s || '').replace(/[^0-9]/g, '');

export type Instruction =
  | { kind: 'message'; ch: 'wa' | 'email'; who: EntityHit | null; mkind: 'docs' | 'status' | 'nudge' }
  | { kind: 'log'; who: EntityHit | null; lender?: string }
  | { kind: 'stage'; who: EntityHit | null; lender?: string; stId: string; stName: string }
  | { kind: 'pending'; who: EntityHit | null }
  | { kind: 'cadence'; who: EntityHit | null; cad: string }
  | { kind: 'status'; who: EntityHit | null }
  | { kind: 'sendall' }
  | { kind: 'snooze'; who: EntityHit | null; days: number }
  | { kind: 'note'; who: EntityHit | null; text: string }
  | { kind: 'mandate'; who: EntityHit | null }
  | { kind: 'fit'; who: EntityHit | null }
  | { kind: 'ask'; q: string }
  | { kind: 'export' }
  | { kind: 'newcust'; name: string; phone: string }
  | { kind: 'view'; view: string; label: string }
  | { kind: 'nav'; target: EntityHit }
  | { kind: 'openfile'; cust: EntityHit; lender: EntityHit; app: Application | undefined }
  | { kind: 'schedule'; type: 'meeting' | 'call' | 'visit' | 'task'; when: WhenResult | null; who: EntityHit | null; text: string }
  | { kind: 'unsure'; text: string };

const STW: [RegExp, string, string][] = [
  [/sanction(ed)?\b/, 'sanction', 'Sanction Awaited'],
  [/term ?sheet|\bts\b|ts accept/, 'ts', 'TS Acceptance Pending'],
  [/disburse(d|ment)?\s*pending|awaiting disburs/, 'disbpend', 'Disbursement Pending'],
  [/disburs(ed|al|ement)\b/, 'disbursed', 'Disbursed'],
  [/reject(ed)?\s*by\s*(the\s*)?customer|customer\s*(rejected|dropped|walked)|dropped/, 'custrej', 'Customer Rejected'],
  [/reject(ed)?\b|declined|said no/, 'rejected', 'Rejected'],
  [/hold|park/, 'hold', 'Hold'],
  [/\blogin\b|logged in/, 'login', 'Login'],
  [/feedback/, 'feedback', 'Lender Feedback Awaited'],
  [/quer(y|ies)/, 'queries', 'Queries Revert Pending'],
  [/\bpd\b|personal discussion/, 'pd', 'PD Call'],
  [/legal|vetting/, 'legal', 'Legal Vet'],
  [/doc(ument)?s? pending|docs\b/, 'docs', 'Docs Pending'],
  [/mandate/, 'mandate', 'Mandate Sign'],
  [/meeting/, 'meeting', 'Meeting Pending'],
];

export function parseInstruction(
  txt: string, companies: Company[], deals: Deal[], applications: Application[], lenders: Lender[],
): Instruction {
  const t = txt.trim();
  const low = t.toLowerCase();
  const ff = (s: string) => fuzzyFind(s, companies, deals, applications, lenders);
  const lenderNameById = new Map(lenders.map((l) => [l.id, l.name]));
  const lenderNames = [...new Set(applications.map((a) => (a.lenderId && lenderNameById.get(a.lenderId)) || 'Unassigned'))].filter((l) => l !== 'Unassigned');

  if (/^(whatsapp|wa|message|msg|text|email|mail)\b/.test(low)) {
    const ch = /^(email|mail)/.test(low) ? 'email' : 'wa';
    const mkind = /doc|paper|kyc|pending/.test(low) ? 'docs' : /status|update/.test(low) ? 'status' : 'nudge';
    return { kind: 'message', ch, who: ff(low), mkind };
  }
  if (/^(log|add lender|send to)\b/.test(low)) {
    const who = ff(low);
    const lender = lenderNames.filter((l) => low.includes(l.toLowerCase())).sort((a, b) => b.length - a.length)[0];
    if (who && who.type === 'cust') return { kind: 'log', who, lender };
  }
  const stHit = STW.find(([re]) => re.test(low));
  if (/^(mark|move|set)\b/.test(low) && stHit) {
    const who = fuzzyFindBoth(low, companies, applications, lenders).cust ?? ff(low);
    const lender = lenderNames.filter((l) => low.includes(l.toLowerCase())).sort((a, b) => b.length - a.length)[0];
    return { kind: 'stage', who, lender, stId: stHit[1], stName: stHit[2] };
  }
  if (/^(what|which)\b.*\b(pending|missing|outstanding|left|available|availability)\b/.test(low) || /^pending\b/.test(low)
    || /^(documents?|docs?)\s+(pending|missing|outstanding|due)\b/.test(low)
    || /\bdocuments?\s+(available|availability)\b/.test(low) || /\bdocs?\s+(available|availability)\b/.test(low))
    return { kind: 'pending', who: ff(low) };
  if (/\b(update|updates|status)\b/.test(low) && /\b(daily|every ?3|3 ?day|weekly|fortnight|monthly|stop|off)\b/.test(low)) {
    const cad = /daily/.test(low) ? '3day' : /every ?3|3 ?day/.test(low) ? '3day' : /weekly|week/.test(low) ? 'weekly'
      : /fortnight/.test(low) ? 'fortnight' : /monthly|month/.test(low) ? 'monthly' : 'off';
    return { kind: 'cadence', who: ff(low), cad };
  }
  if (/\bstatus\b/.test(low) || /\bhow is\b.*\b(doing|going|it looking)\b/.test(low)) return { kind: 'status', who: ff(low) };
  if (/^(send|do)\b.*\b(updates?|today)\b/.test(low)) return { kind: 'sendall' };
  if (/^(snooze|hide|postpone|push)\b/.test(low)) {
    const n = low.match(/(\d+)\s*(day|days|week|weeks)/);
    const days = n ? +n[1] * (/week/.test(n[2]) ? 7 : 1) : 1;
    return { kind: 'snooze', who: ff(low), days };
  }
  if (/^(note|remark)\b/.test(low)) {
    const txt2 = t.replace(/^(note|remark)\s*(on|for)?\s*/i, '');
    const who = ff(low);
    return { kind: 'note', who, text: who ? txt2.replace(new RegExp(reEsc(who.label), 'i'), '').replace(/^[:\-,\s]+/, '') : txt2 };
  }
  if (/\bmandate\b/.test(low) && /^(draft|make|prepare|create)\b/.test(low)) return { kind: 'mandate', who: ff(low) };
  if (/\b(who|which lender|where)\b/.test(low) && /\b(log|send|try|approach|fit)\b/.test(low)) return { kind: 'fit', who: ff(low) };
  if (/\bhow (many|much)\b/.test(low)) return { kind: 'ask', q: low };
  if (/^export\b/.test(low)) return { kind: 'export' };
  if (/^(new customer|add customer|create customer)\b/.test(low)) {
    const rest = t.replace(/^(new customer|add customer|create customer)\s*/i, '');
    const ph = (rest.match(/(?:^|[^0-9])((?:\+?91[- ]?)?[6-9]\d{9})(?![0-9])/) || [])[1] || '';
    return { kind: 'newcust', name: rest.replace(/(?:\+?91[- ]?)?[6-9]\d{9}/, '').replace(/[-,|]\s*$/, '').trim(), phone: digits(ph).slice(-10) };
  }
  if (/^(show|open|go to|find)\b/.test(low)) {
    const navMap: [string, string][] = [
      ['gone quiet', 'home'], ['stalled', 'home'], ['disbursed', 'home'], ['closing', 'home'], ['waiting', 'home'],
      ['deals', 'deals'], ['customers', 'customers'], ['lenders', 'lenders'], ['documents', 'documents'],
      ['products', 'products'], ['renewals', 'renewals'], ['settings', 'settings'], ['overview', 'home'],
    ];
    const target = ff(low);
    if (target) return { kind: 'nav', target };
    const nav = navMap.find(([k]) => low.includes(k));
    if (nav) return { kind: 'view', view: nav[1], label: nav[0] };
  }
  {
    const both = fuzzyFindBoth(low, companies, applications, lenders);
    if (both.cust && both.lender) {
      const dealIds = new Set(deals.filter((d) => d.companyId === both.cust!.id).map((d) => d.id));
      return {
        kind: 'openfile', cust: both.cust, lender: both.lender,
        app: applications.find((a) => dealIds.has(a.dealId) && (a.lenderId && lenderNameById.get(a.lenderId)) === both.lender!.label),
      };
    }
  }
  const kind: 'call' | 'visit' | 'task' | 'meeting' = /\bcall\b/.test(low) ? 'call' : /\bvisit\b|\bsite\b/.test(low) ? 'visit'
    : /\bremind\b|\bfollow ?up\b|\btask\b/.test(low) ? 'task' : 'meeting';
  const when = parseWhen(low);
  const who = ff(low);
  const schedVerb = /\b(meet|meeting|call|visit|site|remind|reminder|follow ?up|task|schedule|catch ?up|drop by)\b/.test(low);
  if (!when && !schedVerb) return { kind: 'unsure', text: t };
  return { kind: 'schedule', type: kind, when, who, text: t };
}

export interface IntentResult { say: string; navigateTo?: string }

export function runIntent(
  p: Instruction,
  companies: Company[],
  deals: Deal[],
  applications: Application[],
  lenders: Lender[],
  disbursements: Disbursement[],
  docsByCompany: Record<string, Record<string, DocRecord>>,
): IntentResult {
  const companyOf = (who: EntityHit | null) => (who && who.type === 'cust' ? companies.find((c) => c.id === who.id) : undefined);
  const dealsOf = (companyId: string) => deals.filter((d) => d.companyId === companyId);
  const appsOf = (companyId: string) => {
    const ids = new Set(dealsOf(companyId).map((d) => d.id));
    return applications.filter((a) => ids.has(a.dealId));
  };
  const lenderNameById = new Map(lenders.map((l) => [l.id, l.name]));
  const lenderNameFor = (id: string | null) => (id && lenderNameById.get(id)) || 'Unassigned';

  switch (p.kind) {
    case 'status': {
      const c = companyOf(p.who);
      if (!c) return { say: "I couldn't tell which customer — mention their name, e.g. \"status of Acme Corp\"." };
      const cDeals = dealsOf(c.id);
      const live = appsOf(c.id).filter((a) => !isSettled(a.status));
      const body = live.length
        ? live.slice(0, 10).map((a) => `• ${esc(lenderNameFor(a.lenderId))} — ${a.status}${a.sanctionedAmount ? ` (₹${a.sanctionedAmount} Cr)` : ''}`).join('<br>')
        : 'No live lender files right now.';
      const single = cDeals.length === 1 ? cDeals[0] : undefined;
      const headline = single ? `${single.productId || 'facility'}${single.amountRequested ? ` · ₹${single.amountRequested} Cr` : ''}` : `${cDeals.length} deals`;
      return { say: `<b>${esc(c.name)}</b> — ${headline}:<div style="margin-top:8px;line-height:1.8;font-size:12px">${body}</div>`, navigateTo: `/customers/${c.id}` };
    }
    case 'ask': {
      const q = p.q;
      const sanct = applications.filter((a) => ['sanction', 'ts', 'disbpend', 'disbursed'].includes(a.status));
      const logged = applications.filter((a) => a.loginDate);
      const thisMonth = new Date().toISOString().slice(0, 7);
      const disbMTD = disbursements.filter((d) => d.date?.slice(0, 7) === thisMonth).reduce((s, d) => s + d.amount, 0);
      const disbFY = disbursements.reduce((s, d) => s + d.amount, 0);
      const stuck = applications.filter((a) => !isSettled(a.status) && (a.stageAt || a.loginDate) && Math.round((Date.now() - new Date(a.stageAt || a.loginDate!).getTime()) / 86400000) > 7);
      const docQ = companies.filter((c) => {
        const need = entityChecklist(ENTITY_TYPE_LABELS[c.entityType]);
        const records = docsByCompany[c.id] || {};
        return need.some((n) => (records[n] || {}).st !== 'received' && (records[n] || {}).st !== 'sent');
      });
      let ans: string;
      if (/sanction/.test(q)) ans = `<b>${sanct.length}</b> files have reached sanction. Login to sanction runs at ${Math.round((sanct.length / Math.max(1, logged.length)) * 100)}%.`;
      else if (/disburs|money/.test(q)) ans = (disbMTD ? `<b>₹${disbMTD} Cr</b> disbursed this month` : '<b>Nothing</b> disbursed yet this month') + `, ₹${disbFY} Cr this financial year.`;
      else if (/quiet|stall/.test(q)) ans = `<b>${stuck.length}</b> live files have not moved in 7 days or more.`;
      else if (/pending|document/.test(q)) ans = `<b>${docQ.length}</b> customers still owe documents.`;
      else if (/customer/.test(q)) ans = `<b>${companies.length}</b> customers, ${applications.length} lender files, ${applications.filter((a) => !isSettled(a.status)).length} of them live.`;
      else if (/lender/.test(q)) ans = `<b>${new Set(applications.map((a) => a.lenderId)).size}</b> lenders on record.`;
      else ans = 'I can answer on sanctions, disbursals, quiet files, documents, customers and lenders.';
      return { say: ans };
    }
    case 'export': {
      const n = exportBookCsv(companies, deals, applications, lenders, disbursements, docsByCompany);
      return { say: `Exported ${n} row${n === 1 ? '' : 's'} to CSV.` };
    }
    case 'view':
      return { say: `Opening <b>${esc(p.label)}</b>.`, navigateTo: `/${p.view}` };
    case 'nav':
      return { say: `Opening <b>${esc(p.target.label)}</b>.`, navigateTo: p.target.type === 'cust' ? `/customers/${p.target.id}` : `/lenders/${encodeURIComponent(p.target.id)}` };
    case 'openfile':
      if (p.app) return { say: `Opening <b>${esc(p.cust.label)} × ${esc(p.lender.label)}</b>.`, navigateTo: `/file/${p.app.id}` };
      return { say: `No file on record between <b>${esc(p.cust.label)}</b> and <b>${esc(p.lender.label)}</b> yet.`, navigateTo: `/customers/${p.cust.id}` };
    case 'newcust':
      if (!p.name) return { say: 'What is the customer called?' };
      return { say: `Head to Customers and use "New customer" to add <b>${esc(p.name)}</b>${p.phone ? ` (${esc(p.phone)})` : ''} — creating one from here isn't wired up yet.`, navigateTo: '/customers' };
    case 'log': {
      const c = companyOf(p.who);
      if (!c) return { say: "I couldn't tell which customer — mention their name." };
      return { say: `Open <b>${esc(c.name)}</b>'s page to log ${p.lender ? `with <b>${esc(p.lender)}</b>` : 'more lenders'} — this isn't wired up from here yet.`, navigateTo: `/customers/${c.id}` };
    }
    case 'cadence': {
      const c = companyOf(p.who);
      if (!c) return { say: "I couldn't tell which customer — mention their name." };
      return { say: `Set this from <b>${esc(c.name)}</b>'s deal Details panel — the "Update cadence" field.`, navigateTo: `/customers/${c.id}` };
    }
    case 'snooze':
      return { say: 'Snoozing isn’t wired up yet — open Reminders and use "Not today" on the ones you want to hide.', navigateTo: '/reminders' };
    case 'sendall':
      return { say: 'Sending everything due needs Reminders’ bulk-send actions.', navigateTo: '/reminders' };
    case 'mandate': {
      const c = companyOf(p.who);
      if (!c) return { say: "I couldn't tell which customer — mention their name." };
      return { say: `Draft it from <b>${esc(c.name)}</b>'s Mandate panel.`, navigateTo: `/customers/${c.id}` };
    }
    case 'fit':
      return { say: 'Lender-fit scoring from your own book isn’t built yet.' };
    default:
      return { say: 'Not sure what to do with that yet.' };
  }
}
