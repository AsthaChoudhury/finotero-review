import { cadenceOf, isSettled, stg } from '../types/pipeline';
import type { Reminder } from '../types/reminder';
import type { Meeting } from './assistantParsing';
import {
  docProgress, type ApiApplication, type ApiChecklistItem, type ApiCompany, type ApiCompanyDocument, type ApiDeal,
  type ApiLender,
} from './queries';

const DAY = 86400000;
const isoDay = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const days = (from: string, to: string) =>
  Math.round((new Date(to.slice(0, 10)).getTime() - new Date(from.slice(0, 10)).getTime()) / DAY);
const addMonths = (iso: string, m: number) => {
  const d = new Date(iso.slice(0, 10)); d.setMonth(d.getMonth() + m); return isoDay(d);
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso.slice(0, 10)); d.setDate(d.getDate() + n); return isoDay(d);
};

export type ReminderRow = Reminder & { dealId?: string; meetId?: string };

export const buildReminders = (input: {
  companies: ApiCompany[]; deals: ApiDeal[]; applications: ApiApplication[]; lenders: ApiLender[];
  meetings: Meeting[]; checklist: ApiChecklistItem[]; companyDocs: ApiCompanyDocument[];
}, now = new Date()): ReminderRow[] => {
  const { companies, deals, applications: apps, lenders, meetings, checklist, companyDocs } = input;
  const today = isoDay(now);
  const out: ReminderRow[] = [];
  const push = (r: Omit<ReminderRow, 'late'>) => out.push({ ...r, late: r.due ? days(today, r.due) : null });
  const company = new Map(companies.map((c) => [c.id, c]));
  const live = apps.filter((a) => !isSettled(a.status));
  const awake = (a: ApiApplication) => !a.snoozeUntil || a.snoozeUntil <= today;
  const who = (a: ApiApplication) => `${a.companyName} × ${a.lenderName || 'no lender'}`;

  live.filter((a) => a.nextActionDate && awake(a)).forEach((a) => push({
    kind: 'followup', id: `f${a.id}`, due: a.nextActionDate, cid: a.companyId, appId: a.id,
    title: a.nextAction || 'Follow up', sub: who(a),
  }));

  deals.forEach((d) => {
    const cd = cadenceOf({ cadence: d.cadence ?? undefined }); if (!cd.days) return;
    const c = company.get(d.companyId); if (!c) return;
    const since = days(d.lastStatusAt || d.createdAt, today);
    if (since - cd.days < 0) return;
    const withLenders = live.filter((a) => a.dealId === d.id);
    push({
      kind: 'status', id: `s${d.id}`, cid: c.id, dealId: d.id,
      due: d.lastStatusAt ? addDays(d.lastStatusAt, cd.days) : today,
      title: `Status update due · every ${cd.days} days`,
      sub: `${c.name} · ${withLenders.length ? `${withLenders.length} live with ${withLenders.slice(0, 2).map((a) => a.lenderName).join(', ')}` : 'nothing live'}`
        + ` · ${d.lastStatusAt ? `last update ${since}d ago` : 'never updated'}`,
    });
  });

  companies.forEach((c) => {
    if (!live.some((a) => a.companyId === c.id)) return;
    const su = docProgress(c.entityType, checklist, companyDocs.filter((d) => d.companyId === c.id), apps.filter((a) => a.companyId === c.id));
    const n = su.pending.length + su.query.length;
    if (n < 3) return;
    push({
      kind: 'docs', id: `d${c.id}`, due: today, cid: c.id,
      title: `${n} documents still with the customer`, sub: `${c.name} · ${su.inHand.length} of ${su.need.length} in hand`,
    });
  });

  meetings.forEach((m) => push({
    kind: 'meeting', id: `m${m.id}`, due: m.date, time: m.time, cid: null, meetId: m.id,
    title: m.title, sub: (m.note || '').slice(0, 80),
  }));

  deals.forEach((d) => {
    const c = company.get(d.companyId); if (!c) return;
    if (d.renewalDate && days(today, d.renewalDate) <= 90) {
      const lender = lenders.find((l) => l.id === d.existingLenderId)?.name;
      push({
        kind: 'renewal', id: `r${d.id}`, due: d.renewalDate, cid: c.id, dealId: d.id,
        title: `Renewal ${d.renewalDate < today ? 'overdue' : 'due'}`, sub: `${c.name} · ${lender || 'no lender on file'}`,
      });
    }
    if (d.mandateDate && d.mandateValidityMonths) {
      const ends = addMonths(d.mandateDate, d.mandateValidityMonths);
      if (days(today, ends) <= 30) {
        push({
          kind: 'mandate', id: `md${d.id}`, due: ends, cid: c.id, dealId: d.id,
          title: `Mandate ${ends < today ? 'expired' : 'expires'}`, sub: c.name,
        });
      }
    }
  });

  lenders.filter((l) => l.agrDate && l.agrValidityM).forEach((l) => {
    const ends = addMonths(l.agrDate!, l.agrValidityM!);
    if (days(today, ends) > 30) return;
    push({
      kind: 'empanel', id: `e${l.id}`, due: ends, cid: null, lender: l.name,
      title: `Empanelment ${ends < today ? 'lapsed' : 'expiring'}`, sub: l.name,
    });
  });

  live.filter((a) => {
    const ref = a.stageAt || a.loginDate;
    return ref && days(ref, today) > 7 && !a.nextActionDate && awake(a);
  }).slice(0, 20).forEach((a) => push({
    kind: 'quiet', id: `q${a.id}`, due: today, cid: a.companyId, appId: a.id,
    title: `No movement in ${days((a.stageAt || a.loginDate)!, today)} days`, sub: `${who(a)} · ${stg(a.status).name}`,
  }));

  return out.sort((x, y) => String(x.due || '9999').localeCompare(String(y.due || '9999')));
};
