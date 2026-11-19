import { useMemo } from 'react';
import type { Company } from '../types/company';
import type { Application, Deal, Disbursement } from '../types/deal';
import type { Lender } from '../types/lender';
import type { DocRecord } from '../types/documents';
import type { Meeting } from './assistantParsing';
import {
  useAllCompanyDocuments, useApplications, useCompanies, useDeals, useDisbursements, useLenders, useMeetings,
  type ApiApplication, type ApiCompany, type ApiCompanyDocument, type ApiDeal, type ApiDisbursement,
  type ApiLender, type ApiMeeting,
} from './queries';

const s = (v: string | null | undefined) => v ?? '';

export const toCompany = (c: ApiCompany): Company => ({
  id: c.id, name: c.name, entityType: c.entityType, contactPhone: s(c.contactPhone), contactEmail: s(c.contactEmail),
  createdAt: c.createdAt, updatedAt: c.updatedAt,
});

export const toDeal = (d: ApiDeal): Deal => ({
  id: d.id, companyId: d.companyId, existingLenderId: d.existingLenderId, amountRequested: d.amountRequested,
  productId: d.productId, referrer: s(d.referrer), renewalDate: d.renewalDate, remarks: s(d.remarks),
  driveFolderId: d.driveFolderId, driveFolderUrl: d.driveFolderUrl,
  assignedTo: d.assignedToId, assignedAt: d.assignedAt, assignedBy: d.assignedById,
  renewalStatus: d.renewalStatus, cadence: d.cadence || 'off', lastStatusAt: d.lastStatusAt,
  mandateStatus: d.mandateStatus || 'pending', mandateDate: d.mandateDate, mandateFeePct: d.mandateFeePct,
  mandateValidityMonths: d.mandateValidityMonths, mandateMinFee: d.mandateMinFee, mandateTrigger: d.mandateTrigger,
  mandateExclusive: d.mandateExclusive, mandateText: s(d.mandateText), mandateApprovedAt: d.mandateApprovedAt,
  mandateSentAt: d.mandateSentAt, mandateFwdAt: d.mandateFwdAt, createdAt: d.createdAt, updatedAt: d.updatedAt,
});

export const toApplication = (a: ApiApplication): Application => ({
  id: a.id, dealId: a.dealId, lenderId: a.lenderId, productId: a.productId, status: a.status, stageAt: a.stageAt,
  loginDate: a.loginDate, loggedAmount: a.loggedAmount, sanctionedAmount: a.sanctionedAmount, outcomeDate: a.outcomeDate,
  lenderRemarks: s(a.lenderRemarks), nextAction: s(a.nextAction), nextActionDate: a.nextActionDate,
  snoozeUntil: a.snoozeUntil, createdAt: a.createdAt, updatedAt: a.updatedAt,
});

export const toLender = (l: ApiLender): Lender => ({
  id: l.id, name: l.name, spoc: s(l.spoc), email: s(l.email), agrStatus: l.agrStatus || 'pending',
  agrDate: l.agrDate, agrValidityM: l.agrValidityM, payoutPct: l.payoutPct,
});

export const toDisbursement = (d: ApiDisbursement): Disbursement => ({
  id: d.id, applicationId: d.applicationId, date: d.disbursedOn, amount: Number(d.amount), reference: s(d.reference),
});

const pad = (n: number) => String(n).padStart(2, '0');

export const toMeeting = (m: ApiMeeting): Meeting => {
  const at = new Date(m.meetingAt);
  return {
    id: m.id, kind: m.kind, title: m.title, note: s(m.note), link: m.link ?? undefined,
    date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
};

export const meetingAtIso = (date: string, time: string) => new Date(`${date}T${time || '10:00'}`).toISOString();

export const docsByCompanyOf = (docs: ApiCompanyDocument[]) => {
  const out: Record<string, Record<string, DocRecord>> = {};
  docs.forEach((d) => {
    (out[d.companyId] ??= {})[d.docName] = { st: d.status, src: d.source ?? '', link: d.driveFileUrl ?? '', at: d.updatedAt };
  });
  return out;
};

export const useBook = () => {
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const lendersQ = useLenders();
  const disbQ = useDisbursements();
  const meetingsQ = useMeetings();
  const docsQ = useAllCompanyDocuments();

  const book = useMemo(() => ({
    companies: (companiesQ.data ?? []).map(toCompany),
    deals: (dealsQ.data ?? []).map(toDeal),
    applications: (appsQ.data ?? []).map(toApplication),
    lenders: (lendersQ.data ?? []).map(toLender),
    disbursements: (disbQ.data ?? []).map(toDisbursement),
    meetings: (meetingsQ.data ?? []).map(toMeeting),
    docsByCompany: docsByCompanyOf(docsQ.data ?? []),
  }), [companiesQ.data, dealsQ.data, appsQ.data, lendersQ.data, disbQ.data, meetingsQ.data, docsQ.data]);

  const queries = [companiesQ, dealsQ, appsQ, lendersQ, disbQ, meetingsQ, docsQ];
  return { ...book, ready: queries.every((q) => q.isSuccess), meetingsRaw: meetingsQ.data ?? [] };
};
