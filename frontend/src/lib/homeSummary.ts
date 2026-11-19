import { defaultSources, type Source } from '../components/shared/SourcesBar';
import { PHASES, isSettled } from '../types/pipeline';
import {
  disbursedByApp, docProgress, type ApiApplication, type ApiChecklistItem, type ApiCompany, type ApiCompanyDocument,
  type ApiDeal, type ApiDisbursement, type ApiLender, type ApiProduct,
} from './queries';
import type { Meeting } from './assistantParsing';

export interface WaitingItem {
  appId: string; companyId: string; customerName: string; lender: string; status: string;
  outcomeDate: string | null; ageDays: number | null; value: number;
}
export interface NeedsItem {
  appId: string; companyId: string; customerName: string; lender: string; status: string;
  nextAction: string; kind: 'due' | 'quiet'; daysUntilOrQuiet: number;
}
export interface ClosingItem { appId: string; companyId: string; customerName: string; lender: string; status: string; value: number }
export interface RenewalItem { companyId: string; customerName: string; lender: string; renewalStatus: string; daysUntil: number }
export interface ScheduleItem { id: string; date: string; time: string; title: string; note: string; daysUntil: number }
export interface KpiMonth { loginsM: number; loginsLM: number; sancM: number; sancLM: number; disbLM: number; winRate: number; wonCount: number; lostCount: number; medianTatDays: number | null }
export interface PhaseTotal { name: string; c: string; count: number; value: number }

export interface HomeSummary {
  waitingVal: number; waitingCount: number; oldestDays: number;
  likelyVal: number; likelyCount: number; disbPendCount: number;
  disbMTD: number; disbFY: number; liveCount: number; pipeVal: number;
  stuckCount: number; dueCount: number;
  freshCustomers: { id: string; name: string; product: string; amt: number | null; lenderCount: number; daysAgo: number }[];
  waiting: WaitingItem[];
  needs: NeedsItem[];
  closing: ClosingItem[];
  renewals: RenewalItem[];
  schedule: ScheduleItem[];
  customerCount: number; openDeals: number; docPendingCount: number; overdueFollowups: number; missingContactCount: number;
  kpi: KpiMonth;
  phases: PhaseTotal[];
  sources: Source[];
}

const DAY = 86400000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(b.slice(0, 10)).getTime() - new Date(a.slice(0, 10)).getTime()) / DAY);
const monthKey = (iso: string | null | undefined) => (iso ? iso.slice(0, 7) : '');
const num = (v: number | null | undefined) => Number(v) || 0;
const appValue = (a: ApiApplication) => num(a.sanctionedAmount) || num(a.loggedAmount);

export const buildHomeSummary = (input: {
  companies: ApiCompany[]; deals: ApiDeal[]; applications: ApiApplication[];
  lenders: ApiLender[]; products: ApiProduct[]; disbursements: ApiDisbursement[]; meetings: Meeting[];
  checklist: ApiChecklistItem[]; companyDocs: ApiCompanyDocument[];
}, now = new Date()): HomeSummary => {
  const { companies, deals, applications: apps, lenders, products, disbursements, meetings, checklist, companyDocs } = input;
  const today = isoDay(now);
  const thisMonth = today.slice(0, 7);
  const lastMonth = isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 15)).slice(0, 7);
  const fyStart = isoDay(new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1));

  const lenderName = (id: string | null) => lenders.find((l) => l.id === id)?.name ?? '';
  const productName = (id: string | null) => products.find((p) => p.id === id)?.name ?? '';
  const row = (a: ApiApplication) => ({
    appId: a.id, companyId: a.companyId, customerName: a.companyName, lender: a.lenderName ?? '', status: a.status,
  });

  const waiting: WaitingItem[] = apps.filter((a) => a.status === 'disbpend').map((a) => ({
    ...row(a), outcomeDate: a.outcomeDate,
    ageDays: a.outcomeDate ? daysBetween(a.outcomeDate, today) : null,
    value: appValue(a),
  }));

  const closing: ClosingItem[] = apps.filter((a) => a.status === 'sanction' || a.status === 'ts')
    .map((a) => ({ ...row(a), value: appValue(a) }));

  const disbursed = apps.filter((a) => a.status === 'disbursed');
  const withTranches = disbursedByApp(disbursements);
  const liveAppIds = new Set(apps.map((a) => a.id));
  const moneyEvents: { date: string; amount: number }[] = [
    ...disbursements.filter((t) => liveAppIds.has(t.applicationId)).map((t) => ({ date: t.disbursedOn, amount: Number(t.amount) })),
    ...disbursed.filter((a) => !withTranches.has(a.id) && (a.stageAt ?? a.outcomeDate))
      .map((a) => ({ date: (a.stageAt ?? a.outcomeDate)!, amount: appValue(a) })),
  ];
  const disbIn = (pred: (d: string) => boolean) =>
    moneyEvents.filter((e) => pred(e.date)).reduce((s, e) => s + e.amount, 0);

  const live = apps.filter((a) => !isSettled(a.status));
  const pipeVal = live.reduce((s, a) => s + num(a.loggedAmount), 0);

  const stuck = live.filter((a) => {
    const ref = a.stageAt || a.loginDate;
    return ref && daysBetween(ref, today) > 7 && !a.nextActionDate;
  });
  const due = live.filter((a) => a.nextActionDate && a.nextActionDate <= today);

  const needs: NeedsItem[] = [
    ...due.map((a) => ({ ...row(a), nextAction: a.nextAction ?? '', kind: 'due' as const, daysUntilOrQuiet: daysBetween(today, a.nextActionDate!) })),
    ...stuck.map((a) => ({ ...row(a), nextAction: a.nextAction ?? '', kind: 'quiet' as const, daysUntilOrQuiet: daysBetween((a.stageAt || a.loginDate)!, today) })),
  ];

  const companyName = (id: string) => companies.find((c) => c.id === id)?.name ?? '';
  const renewals: RenewalItem[] = deals.filter((d) => d.renewalDate).map((d) => ({
    companyId: d.companyId, customerName: d.companyName || companyName(d.companyId),
    lender: lenderName(d.existingLenderId), renewalStatus: d.renewalStatus ?? '',
    daysUntil: daysBetween(today, d.renewalDate!),
  })).filter((r) => r.daysUntil <= 90).sort((a, b) => a.daysUntil - b.daysUntil);

  const freshCustomers = companies
    .filter((c) => { const n = daysBetween(c.createdAt, today); return n >= 0 && n <= 7; })
    .map((c) => {
      const deal = deals.find((d) => d.companyId === c.id);
      return {
        id: c.id, name: c.name, product: productName(deal?.productId ?? null),
        amt: deal?.amountRequested ?? null,
        lenderCount: apps.filter((a) => a.companyId === c.id).length,
        daysAgo: daysBetween(c.createdAt, today),
      };
    });

  const won = disbursed.length;
  const lost = apps.filter((a) => a.status === 'rejected' || a.status === 'custrej').length;
  const tats = apps.filter((a) => a.loginDate && a.outcomeDate)
    .map((a) => daysBetween(a.loginDate!, a.outcomeDate!)).sort((x, y) => x - y);

  const liveCompanyIds = new Set(live.map((a) => a.companyId));

  return {
    waitingVal: waiting.reduce((s, w) => s + w.value, 0),
    waitingCount: waiting.length,
    oldestDays: waiting.reduce((m, w) => Math.max(m, w.ageDays || 0), 0),
    likelyVal: closing.reduce((s, c) => s + c.value, 0),
    likelyCount: closing.length,
    disbPendCount: waiting.length,
    disbMTD: disbIn((d) => monthKey(d) === thisMonth),
    disbFY: disbIn((d) => d.slice(0, 10) >= fyStart),
    liveCount: live.length,
    pipeVal,
    stuckCount: stuck.length,
    dueCount: due.length,
    freshCustomers, waiting, needs, closing, renewals,
    schedule: meetings.filter((m) => m.date >= today)
      .sort((x, y) => `${x.date} ${x.time}`.localeCompare(`${y.date} ${y.time}`))
      .map((m) => ({ id: m.id, date: m.date, time: m.time, title: m.title, note: m.note, daysUntil: daysBetween(today, m.date) })),
    customerCount: companies.length,
    openDeals: liveCompanyIds.size,
    docPendingCount: companies.filter((c) => liveCompanyIds.has(c.id)
      && docProgress(c.entityType, checklist, companyDocs.filter((d) => d.companyId === c.id), apps.filter((a) => a.companyId === c.id))
        .pending.length > 0).length,
    overdueFollowups: live.filter((a) => a.nextActionDate && a.nextActionDate < today).length,
    missingContactCount: companies.filter((c) => !c.contactEmail && !c.contactPhone).length,
    kpi: {
      loginsM: apps.filter((a) => monthKey(a.loginDate) === thisMonth).length,
      loginsLM: apps.filter((a) => monthKey(a.loginDate) === lastMonth).length,
      sancM: apps.filter((a) => monthKey(a.outcomeDate) === thisMonth && a.sanctionedAmount).length,
      sancLM: apps.filter((a) => monthKey(a.outcomeDate) === lastMonth && a.sanctionedAmount).length,
      disbLM: disbIn((d) => monthKey(d) === lastMonth),
      winRate: won + lost ? Math.round((won / (won + lost)) * 100) : 0,
      wonCount: won,
      lostCount: lost,
      medianTatDays: tats.length ? tats[Math.floor(tats.length / 2)] : null,
    },
    phases: PHASES.map((p) => {
      const inPhase = live.filter((a) => p.stages.includes(a.status));
      return { name: p.name, c: p.c, count: inPhase.length, value: inPhase.reduce((s, a) => s + num(a.loggedAmount), 0) };
    }),
    sources: defaultSources,
  };
};
