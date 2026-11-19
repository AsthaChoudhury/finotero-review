import { useQuery } from '@tanstack/react-query';
import { api, unwrap, type ApiEnvelope } from './api';
import type { EntityType } from '../types/company';
import { STAGES } from '../types/pipeline';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  emailStatus: ['communications', 'email-status'] as const,
  driveStatus: ['deals', 'drive-status'] as const,
  companies: ['companies'] as const,
  deals: ['deals'] as const,
  applications: ['applications'] as const,
  lenders: ['lenders'] as const,
  products: ['products'] as const,
  users: ['users'] as const,
  company: (id: string) => ['companies', id] as const,
  application: (id: string) => ['applications', id] as const,
  companyDocuments: (companyId: string) => ['companies', companyId, 'documents'] as const,
  allCompanyDocuments: ['company-documents'] as const,
  allLenderDocuments: ['lender-documents'] as const,
  checklistItems: ['doc-checklist-items'] as const,
  leads: ['leads'] as const,
  leadChangeRequests: (leadId: string) => ['leads', leadId, 'change-requests'] as const,
  pendingLeadChangeRequests: ['lead-change-requests', 'pending'] as const,
  disbursements: ['disbursements'] as const,
  meetings: ['meetings'] as const,
  settings: ['settings'] as const,
  creditAnalyses: ['credit-analyses'] as const,
  communications: (companyId: string) => ['communications', companyId] as const,
};

export interface ApiCompany {
  id: string; organizationId: string; name: string; entityType: EntityType;
  contactEmail: string | null; contactPhone: string | null;
  createdAt: string; updatedAt: string;
}

export interface ApiDeal {
  id: string; organizationId: string; companyId: string; companyName: string;
  existingLenderId: string | null; amountRequested: number | null; productId: string | null;
  referrer: string | null; renewalDate: string | null; remarks: string | null;
  driveFolderId: string | null; driveFolderUrl: string | null;
  assignedToId: string | null; assignedAt: string | null; assignedById: string | null;
  mandateDate: string | null; renewalStatus: string | null; cadence: string | null; lastStatusAt: string | null;
  mandateStatus: string | null; mandateFeePct: number | null; mandateValidityMonths: number | null;
  mandateMinFee: number | null; mandateTrigger: string | null; mandateExclusive: string | null;
  mandateText: string | null; mandateApprovedAt: string | null; mandateSentAt: string | null; mandateFwdAt: string | null;
  version: number; createdAt: string; updatedAt: string;
}

export interface ApiApplication {
  id: string; dealId: string; companyId: string; companyName: string;
  lenderId: string | null; lenderName: string | null; productId: string | null; productName: string | null;
  status: string; stageAt: string | null; loginDate: string | null;
  loggedAmount: number | null; sanctionedAmount: number | null; outcomeDate: string | null;
  lenderRemarks: string | null; nextAction: string | null; nextActionDate: string | null;
  snoozeUntil: string | null; createdAt: string; updatedAt: string;
  holdFromStatus: string | null;
}

export interface ApiLender {
  id: string; organizationId: string; name: string; spoc: string | null; email: string | null;
  payoutPct: number | null; agrStatus: string | null; agreementText: string | null;
  agrDate: string | null; agrValidityM: number | null;
  approvedAt: string | null; sentAt: string | null; liveAt: string | null;
  createdAt: string; updatedAt: string;
}

export interface ApiLenderDocument {
  id: string; lenderId: string; checklistItemId: string; docName: string; category: string;
  status: string; source: string | null; driveFileId: string | null; driveFileUrl: string | null;
  updatedAt: string; updatedById: string | null;
}

export interface ApiUser {
  id: string; organizationId: string; name: string; email: string; role: 'ADMIN' | 'AGENT';
  isActive: boolean; mustChangePassword: boolean; lastSeenAt: string | null; createdAt: string;
  lockedUntil: string | null;
}

export interface ApiChecklistItem {
  id: string; scope: 'CUSTOMER' | 'LENDER'; entityType: EntityType | null; category: string; docName: string;
  sortOrder: number; isRequired: boolean; isActive: boolean;
  phase: 'pre' | 'post';
}
export interface ApiCompanyDocument {
  id: string; companyId: string; checklistItemId: string; docName: string; category: string;
  status: string; source: string | null; driveFileId: string | null; driveFileUrl: string | null;
  updatedAt: string; updatedById: string | null;
}

export interface ApiLead {
  id: string; organizationId: string; name: string; companyName: string | null;
  phone: string | null; email: string | null; source: string | null; productId: string | null;
  stage: string; assignedToId: string | null; assignedAt: string | null; assignedById: string | null;
  note: string | null; nextAt: string | null; convertedDealId: string | null;
  version: number; createdAt: string; updatedAt: string;
}

export interface ApiLeadChangeRequest {
  id: string; leadId: string; requestedById: string; requestedAt: string;
  changes: Record<string, { from: string | null; to: string | null }>;
  reason: string | null; status: 'pending' | 'approved' | 'rejected'; decidedById: string | null; decidedAt: string | null;
}

export const leadDate = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');
export const toNextAt = (date: string | null | undefined) => (date ? `${date}T12:00:00Z` : null);

export interface ApiProduct { id: string; code: string; name: string; isActive: boolean }

export interface ApiDisbursement {
  id: string; applicationId: string; disbursedOn: string; amount: number; reference: string | null;
  createdBy: string; createdAt: string;
}

export interface ApiMeeting {
  id: string; kind: 'meeting' | 'call' | 'visit' | 'task'; title: string; note: string | null; link: string | null;
  meetingAt: string; dealId: string | null; companyId: string | null; companyName: string | null;
  lenderId: string | null; lenderName: string | null; createdById: string; createdAt: string;
}

export interface ApiSettings {
  defaultProductId: string | null; remPushDays: number; remDefaultWin: 'now' | '3d' | '1w' | 'all'; updatedAt: string | null;
}

export interface ApiCreditAnalysis<D = unknown, C = unknown, I = unknown> {
  id: string; name: string; dealId: string | null; companyId: string | null;
  parsedData: D; computed: C; insights: I; badCount: number; warnCount: number;
  createdById: string; createdAt: string; updatedAt: string;
}

interface SpringPage<T> { content: T[]; totalElements: number; totalPages: number; number: number }

const APPLICATIONS_PAGE_SIZE = 1000;

export const fetchCompanies = async () =>
  unwrap((await api.get<ApiEnvelope<ApiCompany[]>>('/api/v1/companies')).data);

export const fetchDeals = async () =>
  unwrap((await api.get<ApiEnvelope<ApiDeal[]>>('/api/v1/deals')).data);

export const fetchApplications = async () => {
  const res = await api.get<ApiEnvelope<SpringPage<ApiApplication>>>('/api/v1/applications', {
    params: { size: APPLICATIONS_PAGE_SIZE },
  });
  return unwrap(res.data).content.map(normalizeApp);
};

const normalizeApp = (a: ApiApplication): ApiApplication => ({
  ...a, status: String(a.status).toLowerCase(), holdFromStatus: a.holdFromStatus ? a.holdFromStatus.toLowerCase() : null,
});

export const fetchApplication = async (id: string) =>
  normalizeApp(unwrap((await api.get<ApiEnvelope<ApiApplication>>(`/api/v1/applications/${id}`)).data));

export const fetchLenders = async () =>
  unwrap((await api.get<ApiEnvelope<ApiLender[]>>('/api/v1/lenders')).data);

export const fetchProducts = async () =>
  unwrap((await api.get<ApiEnvelope<ApiProduct[]>>('/api/v1/products')).data);

export const fetchCompany = async (id: string) =>
  unwrap((await api.get<ApiEnvelope<ApiCompany>>(`/api/v1/companies/${id}`)).data);

export const fetchUsers = async () =>
  unwrap((await api.get<ApiEnvelope<ApiUser[]>>('/api/v1/users')).data);

export const fetchChecklistItems = async () =>
  unwrap((await api.get<ApiEnvelope<ApiChecklistItem[]>>('/api/v1/doc-checklist-items')).data)
    .filter((i) => i.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder);

export const fetchCompanyDocuments = async (companyId: string) =>
  unwrap((await api.get<ApiEnvelope<ApiCompanyDocument[]>>(`/api/v1/companies/${companyId}/documents`)).data)
    .map((d) => ({ ...d, status: String(d.status || 'PENDING').toLowerCase() }));

const normalizeLead = (l: ApiLead): ApiLead => ({ ...l, stage: String(l.stage || 'NEW').toLowerCase() });
const normalizeLeadRequest = (r: ApiLeadChangeRequest): ApiLeadChangeRequest => {
  const changes = { ...r.changes };
  if (changes.stage) {
    changes.stage = { from: changes.stage.from?.toLowerCase() ?? null, to: changes.stage.to?.toLowerCase() ?? null };
  }
  return { ...r, status: String(r.status).toLowerCase() as ApiLeadChangeRequest['status'], changes };
};

export const fetchLeads = async () =>
  unwrap((await api.get<ApiEnvelope<ApiLead[]>>('/api/v1/leads')).data).map(normalizeLead);

export const fetchLeadChangeRequests = async (leadId: string) =>
  unwrap((await api.get<ApiEnvelope<ApiLeadChangeRequest[]>>(`/api/v1/leads/${leadId}/change-requests`)).data).map(normalizeLeadRequest);

export const fetchPendingLeadChangeRequests = async () =>
  unwrap((await api.get<ApiEnvelope<ApiLeadChangeRequest[]>>('/api/v1/lead-change-requests/pending')).data).map(normalizeLeadRequest);

export const fetchAllCompanyDocuments = async () =>
  unwrap((await api.get<ApiEnvelope<ApiCompanyDocument[]>>('/api/v1/company-documents')).data)
    .map((d) => ({ ...d, status: String(d.status || 'PENDING').toLowerCase() }));

export const fetchAllLenderDocuments = async () =>
  unwrap((await api.get<ApiEnvelope<ApiLenderDocument[]>>('/api/v1/lender-documents')).data)
    .map((d) => ({ ...d, status: String(d.status || 'PENDING').toLowerCase() }));

export const fetchDisbursements = async () =>
  unwrap((await api.get<ApiEnvelope<ApiDisbursement[]>>('/api/v1/disbursements')).data);

export const fetchMeetings = async () =>
  unwrap((await api.get<ApiEnvelope<ApiMeeting[]>>('/api/v1/meetings')).data);

export const fetchSettings = async () =>
  unwrap((await api.get<ApiEnvelope<ApiSettings>>('/api/v1/settings')).data);

export const fetchCreditAnalyses = async () =>
  unwrap((await api.get<ApiEnvelope<ApiCreditAnalysis[]>>('/api/v1/credit-analyses')).data);

export const useCompanies = () => useQuery({ queryKey: queryKeys.companies, queryFn: fetchCompanies });
export const useEmailStatus = () => useQuery({
  queryKey: queryKeys.emailStatus,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<{ enabled: boolean }>>('/api/v1/communications/email/status')).data),
  staleTime: 10 * 60 * 1000,
});
export const useDriveStatus = () => useQuery({
  queryKey: queryKeys.driveStatus,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<{ enabled: boolean }>>('/api/v1/deals/drive/status')).data),
  staleTime: 10 * 60 * 1000,
});
export const useDeals = () => useQuery({ queryKey: queryKeys.deals, queryFn: fetchDeals });
export const useApplications = () => useQuery({ queryKey: queryKeys.applications, queryFn: fetchApplications });
export const useLenders = () => useQuery({ queryKey: queryKeys.lenders, queryFn: fetchLenders });
export const useProducts = () => useQuery({ queryKey: queryKeys.products, queryFn: fetchProducts });
export const useUsers = (enabled = true) =>
  useQuery({ queryKey: queryKeys.users, queryFn: fetchUsers, enabled, retry: false, staleTime: 5 * 60_000 });
export const useCompany = (id: string) => useQuery({ queryKey: queryKeys.company(id), queryFn: () => fetchCompany(id), enabled: !!id });
export const useChecklistItems = () => useQuery({ queryKey: queryKeys.checklistItems, queryFn: fetchChecklistItems, staleTime: 5 * 60_000 });
export const useCompanyDocuments = (companyId: string) =>
  useQuery({ queryKey: queryKeys.companyDocuments(companyId), queryFn: () => fetchCompanyDocuments(companyId), enabled: !!companyId });
export const useApplication = (id: string) =>
  useQuery({ queryKey: queryKeys.application(id), queryFn: () => fetchApplication(id), enabled: !!id });
export const useLeads = () => useQuery({ queryKey: queryKeys.leads, queryFn: fetchLeads });
export const useLeadChangeRequests = (leadId: string) =>
  useQuery({ queryKey: queryKeys.leadChangeRequests(leadId), queryFn: () => fetchLeadChangeRequests(leadId), enabled: !!leadId });
export const usePendingLeadChangeRequests = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.pendingLeadChangeRequests, queryFn: fetchPendingLeadChangeRequests, enabled });
export const useAllCompanyDocuments = () =>
  useQuery({ queryKey: queryKeys.allCompanyDocuments, queryFn: fetchAllCompanyDocuments });

const LOGIN_AT = STAGES.findIndex((s) => s.id === 'login');
export const reachedLogin = (apps: Pick<ApiApplication, 'status' | 'loginDate'>[]) =>
  apps.some((a) => !!a.loginDate || STAGES.findIndex((s) => s.id === a.status) >= LOGIN_AT);

export const docProgress = (
  entityType: string, checklist: ApiChecklistItem[], docs: ApiCompanyDocument[], apps: ApiApplication[],
) => {
  const full = checklist.filter((i) => i.scope !== 'LENDER' && i.entityType === entityType);
  const records: Record<string, { st: string; src: string; link: string; at: string }> = {};
  docs.forEach((d) => { records[d.docName] = { st: d.status, src: d.source ?? '', link: d.driveFileUrl ?? '', at: d.updatedAt }; });
  const st = (name: string) => records[name]?.st || 'pending';
  const beforeLogin = !reachedLogin(apps);
  const need = beforeLogin ? full.filter((i) => i.phase === 'pre' || st(i.docName) !== 'pending') : full;
  const names = need.map((n) => n.docName);
  return {
    need, names, records, beforeLogin, later: full.length - need.length,
    inHand: names.filter((n) => ['received', 'sent'].includes(st(n))),
    pending: names.filter((n) => !['received', 'sent', 'query'].includes(st(n))),
    query: names.filter((n) => st(n) === 'query'),
  };
};
export const useAllLenderDocuments = () =>
  useQuery({ queryKey: queryKeys.allLenderDocuments, queryFn: fetchAllLenderDocuments });

export const lenderDocProgress = (checklist: ApiChecklistItem[], docs: ApiLenderDocument[]) => {
  const need = checklist.filter((i) => i.scope === 'LENDER');
  const records: Record<string, { st: string; src: string; link: string; at: string }> = {};
  docs.forEach((d) => { records[d.docName] = { st: d.status, src: d.source ?? '', link: d.driveFileUrl ?? '', at: d.updatedAt }; });
  const st = (name: string) => records[name]?.st || 'pending';
  const names = need.map((n) => n.docName);
  return {
    need, names, records,
    inHand: names.filter((n) => ['received', 'sent'].includes(st(n))),
    pending: names.filter((n) => !['received', 'sent', 'query'].includes(st(n))),
    query: names.filter((n) => st(n) === 'query'),
  };
};

export const useDisbursements = () => useQuery({ queryKey: queryKeys.disbursements, queryFn: fetchDisbursements });
export const useMeetings = () => useQuery({ queryKey: queryKeys.meetings, queryFn: fetchMeetings });
export const useSettings = () => useQuery({ queryKey: queryKeys.settings, queryFn: fetchSettings, staleTime: 5 * 60_000 });
export const useCreditAnalyses = () => useQuery({ queryKey: queryKeys.creditAnalyses, queryFn: fetchCreditAnalyses });

export const disbursedByApp = (rows: ApiDisbursement[] | undefined) => {
  const m = new Map<string, number>();
  (rows ?? []).forEach((d) => m.set(d.applicationId, (m.get(d.applicationId) ?? 0) + Number(d.amount)));
  return m;
};

export const disbursedOf = (
  a: Pick<ApiApplication, 'id' | 'status' | 'sanctionedAmount' | 'loggedAmount'>, byApp: Map<string, number>,
) => byApp.get(a.id) ?? (a.status === 'disbursed' ? Number(a.sanctionedAmount || a.loggedAmount) || 0 : 0);

export interface ApiCommunication {
  id: string; channel: 'whatsapp' | 'email'; kind: string;
  companyId: string | null; dealId: string | null; applicationId: string | null; lenderId: string | null;
  recipient: string | null; subject: string | null; body: string; createdBy: string; createdAt: string;
}

export const useCommunications = (companyId: string) => useQuery({
  queryKey: queryKeys.communications(companyId), enabled: !!companyId,
  queryFn: async () => unwrap((await api.get<ApiEnvelope<ApiCommunication[]>>('/api/v1/communications', { params: { companyId } })).data),
});

