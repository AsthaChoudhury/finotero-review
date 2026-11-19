import { Fragment, useMemo, useState, type FC, type FocusEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { fmtA, fmtD, MANDATE_ST, stg, REN_ST, CADENCE, cadenceOf, MAND_TRIG, MAND_EXCL, isSettled } from '../types/pipeline';
import { ENTITY_TYPE_LABELS, type EntityType } from '../types/company';
import { EditableCell } from '../components/customers/Editablecell';
import { StageSelect } from '../components/customers/Stageselect';
import { StatusSelect } from '../components/shared/StatusSelect';
import { DocChips } from '../components/shared/DocChips';
import type { DocRecord } from '../types/documents';
import {
  IconPlus, IconTrash, IconWhatsapp, IconMail, IconSend, IconClock, IconArrow, IconChevR, IconChevD, IconSpark,
} from '../components/icons/icon';
import { CommonActions } from '../components/shared/CommonActions';
import { ReadNewFiles } from '../components/shared/ReadNewFiles';
import { LogFileModal } from '../components/customers/LogFileModal';
import { NewDealModal } from '../components/customers/NewDealModal';
import { showToast } from '../components/shared/Toast';
import { PickCell } from '../components/shared/PickCell';
import { CustomerComposer, LenderComposer } from '../components/shared/Composers';
import { ComposeModal } from '../components/shared/ComposeModal';
import { MandateModal } from '../components/customers/MandateModal';
import { lenderEmails, mandateEmail, mandateForward } from '../lib/messages';
import { Tranches } from '../components/shared/Tranches';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import {
  disbursedByApp, disbursedOf, useApplications, useCommunications, useSettings, type ApiCommunication, useChecklistItems, useCompany, useCompanyDocuments, useDeals, useDisbursements,
  useDriveStatus, useLenders, useProducts, useUsers, type ApiApplication, type ApiDisbursement, type ApiDeal, type ApiLender, type ApiProduct, type ApiUser, docProgress,
} from '../lib/queries';
import {
  useChangeApplicationStatus, useClaimDeal, useEnsureDriveFolder, useDeleteApplication, useReleaseDeal, useDeleteCompany, useDeleteDeal, useSetCompanyDocumentStatus,
  useUpdateApplication, useUpdateCompany, useUpdateDeal,
  numOrNull, strOrNull,
} from '../lib/mutations';
import { openMeeting } from '../lib/meetingBus';

const DAY = 86400000;
const plural = (n: number, noun: string) => (n ? `${n} ${noun}${n === 1 ? '' : 's'}` : '');

export const CustomerDetail: FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';

  const companyQ = useCompany(id);
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const lendersQ = useLenders();
  const productsQ = useProducts();
  const checklistQ = useChecklistItems();
  const docsQ = useCompanyDocuments(id);
  const disbQ = useDisbursements();
  const usersQ = useUsers(isAdmin);
  const settingsQ = useSettings();
  const [newDealOpen, setNewDealOpen] = useState(false);
  const [compose, setCompose] = useState<{ kind: 'docs' | 'status' | 'nudge'; channel: 'whatsapp' | 'email' } | null>(null);
  const commsQ = useCommunications(id);

  const updateCompany = useUpdateCompany();
  const deleteCompany = useDeleteCompany();
  const setDocStatus = useSetCompanyDocumentStatus();

  const company = companyQ.data;
  const companyDeals = useMemo(() => (dealsQ.data ?? []).filter((d) => d.companyId === id), [dealsQ.data, id]);
  const dealApps = useMemo(() => {
    const apps = appsQ.data ?? [];
    return Object.fromEntries(companyDeals.map((d) => [d.id, apps.filter((a) => a.dealId === d.id)]));
  }, [companyDeals, appsQ.data]);
  const allApps = useMemo(() => companyDeals.flatMap((d) => dealApps[d.id] || []), [companyDeals, dealApps]);

  const docView = useMemo(
    () => (company ? docProgress(company.entityType, checklistQ.data ?? [], docsQ.data ?? [], allApps) : null),
    [company, checklistQ.data, docsQ.data, allApps],
  );
  const need = useMemo(() => docView?.need ?? [], [docView]);
  const records = useMemo(() => {
    const r: Record<string, DocRecord> = {};
    (docsQ.data ?? []).forEach((d) => {
      r[d.docName] = { st: d.status, src: d.source ?? '', link: d.driveFileUrl ?? '', at: d.updatedAt };
    });
    return r;
  }, [docsQ.data]);

  const queries = [companyQ, dealsQ, appsQ, lendersQ, productsQ, checklistQ, docsQ, disbQ];
  const notFound = axios.isAxiosError(companyQ.error) && companyQ.error.response?.status === 404;
  const failed = !notFound ? queries.find((q) => q.isError) : undefined;

  if (notFound) {
    return (
      <>
        <div className="top"><div><h1>Customer</h1></div></div>
        <div className="body"><div className="empty">Company not found.</div></div>
      </>
    );
  }
  if (failed) {
    return (
      <>
        <div className="top"><div><h1>Customer</h1></div></div>
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load this customer: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (!company || queries.some((q) => q.isPending)) {
    return (
      <>
        <div className="top"><div><h1>Customer</h1></div></div>
        <div className="body"><div className="empty">Loading customer…</div></div>
      </>
    );
  }

  const docSt = (name: string) => records[name]?.st || 'pending';
  const needNames = need.map((n) => n.docName);
  const inHand = needNames.filter((n) => ['received', 'sent'].includes(docSt(n)));
  const pending = needNames.filter((n) => !['received', 'sent', 'query'].includes(docSt(n)));
  const query = needNames.filter((n) => docSt(n) === 'query');

  const onSetDocStatus = (name: string, status: string) => {
    const item = need.find((n) => n.docName === name);
    if (!item) return;
    setDocStatus.mutate({
      companyId: company.id, checklistItemId: item.id, status,
      existing: docsQ.data?.find((d) => d.checklistItemId === item.id),
    });
  };

  const entityLabel = ENTITY_TYPE_LABELS[company.entityType];
  const totalRequirement = companyDeals.reduce((s, d) => s + (d.amountRequested || 0), 0);
  const totalSanctioned = allApps.reduce((s, a) => s + (a.sanctionedAmount || 0), 0);
  const disbByApp = disbursedByApp(disbQ.data);
  const totalDisbursed = allApps.reduce((s, a) => s + disbursedOf(a, disbByApp), 0);
  const liveApps = allApps.filter((a) => !isSettled(a.status));
  const earliestDeal = companyDeals.reduce<ApiDeal | null>((m, d) => (!m || d.createdAt < m.createdAt ? d : m), null);
  const inBook = earliestDeal ? Math.round((Date.now() - new Date(earliestDeal.createdAt).getTime()) / DAY) : null;

  const kpis: [string, string, string, string?][] = [
    ['Requirement', fmtA(totalRequirement), `${companyDeals.length} deal${companyDeals.length === 1 ? '' : 's'}`],
    ['Sanctioned', fmtA(totalSanctioned), `${liveApps.length} live of ${allApps.length} files`, '#9C8420'],
    ['Disbursed', fmtA(totalDisbursed), totalDisbursed ? 'money has landed' : 'nothing yet', 'var(--gold)'],
    ['Documents', need.length ? `${inHand.length}/${need.length}` : '—', need.length ? `${pending.length + query.length} outstanding` : 'no checklist set up', query.length ? 'var(--red)' : undefined],
  ];

  return (
    <>
      <div className="top">
        <div><h1>{company.name}</h1><div className="subT">{entityLabel}{inBook != null ? ` · in book ${inBook}d` : ''}</div></div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          {isAdmin && (
            <button
              className="btn gh" style={{ color: 'var(--red)' }} disabled={deleteCompany.isPending}
              onClick={() => {
                const what = [plural(companyDeals.length, 'deal'), plural(allApps.length, 'lender file')].filter(Boolean).join(' and ');
                if (window.confirm(`Delete ${company.name}${what ? ` along with ${what}` : ''}? This can't be undone from the app.`)) {
                  navigate('/customers');
                  deleteCompany.mutate(company.id);
                }
              }}
            >
              <IconTrash />Delete customer
            </button>
          )}
          <CommonActions />
        </div>
      </div>
      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="kpis">
            {kpis.map(([l, v, s, col], i) => (
              <div className="kpi" key={i}>
                <div className="lbl">{l}</div>
                <div className="v mono" style={col ? { color: col, fontSize: 20 } : undefined}>{v}</div>
                <div className="s">{s}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => openMeeting({ companyId: company.id })}><IconClock />Schedule</button>
            <button className="btn pri" onClick={() => setNewDealOpen(true)}><IconPlus />New deal</button>
            {newDealOpen && (
              <NewDealModal
                companyId={company.id} companyName={company.name} products={productsQ.data ?? []} lenders={lendersQ.data ?? []}
                agents={usersQ.data} isAdmin={isAdmin} defaultProductId={settingsQ.data?.defaultProductId ?? null}
                onClose={() => setNewDealOpen(false)} onCreated={() => setNewDealOpen(false)}
              />
            )}
            <button className="btn" style={{ color: '#1E8E5A' }} onClick={() => setCompose({ kind: 'status', channel: 'whatsapp' })}><IconWhatsapp />WhatsApp</button>
            <button className="btn" onClick={() => setCompose({ kind: 'status', channel: 'email' })}><IconMail />Email</button>
            {compose && <CustomerComposer companyId={company.id} kind={compose.kind} channel={compose.channel} onClose={() => setCompose(null)} />}
          </div>

          <div className="recGrid" style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 13, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              {companyDeals.length === 0 && (
                <div className="panel"><div className="empty">No deals yet for this company.</div></div>
              )}
              {companyDeals.map((deal) => (
                <DealSection
                  key={deal.id}
                  deal={deal}
                  applications={dealApps[deal.id] || []}
                  lenders={lendersQ.data ?? []}
                  products={productsQ.data ?? []}
                  tranches={(disbQ.data ?? []).filter((t) => (dealApps[deal.id] || []).some((a) => a.id === t.applicationId))}
                  messages={(commsQ.data ?? []).filter((c) => c.dealId === deal.id)}
                  companyEmail={company.contactEmail}
                  users={usersQ.data}
                  isAdmin={isAdmin}
                  currentUserId={currentUser?.id}
                  navigate={navigate}
                />
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="panel">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  Documents
                  {need.length > 0 && <span className="mono" style={{ letterSpacing: 0, textTransform: 'none', fontSize: 11, color: 'var(--amber)' }}>{pending.length + query.length} outstanding</span>}
                  <ReadNewFiles className="btn gh" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--teal)' }} />
                </h3>
                <div style={{ padding: '0 17px 15px' }}>
                  {need.length ? (
                    <>
                      <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 9 }}>
                        {docView?.beforeLogin
                          ? <>Before Login — the pre-login documents only{docView.later ? `; ${docView.later} more once a file reaches Login` : ''}. </>
                          : <>A file has reached Login — the full checklist. </>}
                        Tick or cross to set a status; click a name to open its file.
                      </div>
                      <DocChips
                        need={needNames} records={records} onSetStatus={onSetDocStatus} listName={`${company.name} documents`}
                        driveLink={companyDeals.find((d) => d.driveFolderUrl)?.driveFolderUrl ?? null}
                      />
                      {pending.length > 0 && (
                        <div className="docHint" style={{ marginTop: 11 }}>
                          <IconMail />
                          <div style={{ flex: 1 }}>{pending.length} document{pending.length > 1 ? 's' : ''} still with the customer.</div>
                          <button className="btn gh" style={{ color: '#1E8E5A' }} onClick={() => setCompose({ kind: 'docs', channel: 'whatsapp' })}><IconWhatsapp />Chase</button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--dim)' }}>No document checklist is set up for {entityLabel} yet. An admin can add one in Settings.</div>
                  )}
                </div>
              </div>

              <div className="panel">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  Details
                  <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 400, color: 'var(--dim)' }}>click any value to edit</span>
                </h3>
                <div style={{ padding: '0 18px 16px' }}>
                  <div className="dRow"><span className="dK">Entity type</span><span className="dV">
                    <select className="q" value={company.entityType} onChange={(e) => updateCompany.mutate({ company, changes: { entityType: e.target.value as EntityType } })}>
                      {Object.entries(ENTITY_TYPE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </span></div>
                  <div className="dRow"><span className="dK">Email</span><span className="dV"><EditableCell value={company.contactEmail} placeholder="add email — every mail action uses it" width={220} onCommit={(v) => updateCompany.mutate({ company, changes: { contactEmail: strOrNull(v) } })} /></span></div>
                  <div className="dRow"><span className="dK">Phone</span><span className="dV"><EditableCell value={company.contactPhone} placeholder="add phone — WhatsApp uses it" width={170} onCommit={(v) => updateCompany.mutate({ company, changes: { contactPhone: strOrNull(v) } })} /></span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

interface DealSectionProps {
  deal: ApiDeal;
  applications: ApiApplication[];
  lenders: ApiLender[];
  products: ApiProduct[];
  tranches: ApiDisbursement[];
  messages: ApiCommunication[];
  companyEmail: string | null;
  users: ApiUser[] | undefined;
  isAdmin: boolean;
  currentUserId: string | undefined;
  navigate: (path: string) => void;
}

const DealSection: FC<DealSectionProps> = ({ deal: d, applications: list, lenders, products, tranches, messages, companyEmail, users, isAdmin, currentUserId, navigate }) => {
  const [expandedApp, setExpandedApp] = useState<Record<string, boolean>>({});
  const [logOpen, setLogOpen] = useState(false);
  const disbByApp = disbursedByApp(tranches);
  const canLog = isAdmin || (!!currentUserId && d.assignedToId === currentUserId);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mandOpen, setMandOpen] = useState(false);
  const [lenderMsg, setLenderMsg] = useState<'file_to_lender' | 'lender_status' | null>(null);
  const [mandateView, setMandateView] = useState<'draft' | 'view' | null>(null);
  const [mandateSend, setMandateSend] = useState<{ kind: 'mandate' | 'mandate_forward'; letter: string } | null>(null);

  const updateDeal = useUpdateDeal();
  const updateApp = useUpdateApplication();
  const changeStatus = useChangeApplicationStatus();
  const deleteDeal = useDeleteDeal();
  const deleteApp = useDeleteApplication();
  const claim = useClaimDeal();
  const release = useReleaseDeal();
  const driveStatus = useDriveStatus();
  const ensureDrive = useEnsureDriveFolder();
  const onPatchDeal = (changes: Partial<ApiDeal>) => {
    if (!isAdmin && d.assignedToId !== currentUserId) { showToast('Claim this customer first to make changes'); return; }
    updateDeal.mutate({ deal: d, changes });
  };
  const onPatchApp = (a: ApiApplication, changes: Parameters<typeof updateApp.mutate>[0]['changes']) => updateApp.mutate({ app: a, changes });

  const agentUsers = (users ?? []).filter((u) => u.role === 'AGENT' && u.isActive !== false);
  const productName = (id: string | null) => products.find((p) => p.id === id)?.name ?? '';
  const appProduct = (a: ApiApplication) => a.productName || productName(a.productId);
  const appLender = (a: ApiApplication) => a.lenderName || 'Unassigned';

  const rej = list.filter((a) => a.status === 'rejected');
  const custRej = list.filter((a) => a.status === 'custrej');
  const live = list.filter((a) => !isSettled(a.status));
  const tats = list.filter((a) => a.loginDate && a.outcomeDate).map((a) => Math.round((new Date(a.outcomeDate!).getTime() - new Date(a.loginDate!).getTime()) / DAY)).filter((v) => v >= 0).sort((x, y) => x - y);
  const best = list.reduce((m, a) => Math.max(m, a.sanctionedAmount || 0), 0);
  const firstLogin = list.map((a) => a.loginDate).filter(Boolean).sort()[0];
  const mand = MANDATE_ST.find((m) => m.id === d.mandateStatus) || MANDATE_ST[0];
  const assignedName = d.assignedToId ? (users?.find((u) => u.id === d.assignedToId)?.name ?? 'Assigned') : null;
  const existingLenderName = lenders.find((l) => l.id === d.existingLenderId)?.name ?? '';
  const lenderOpts = [...lenders].sort((a, b) => a.name.localeCompare(b.name));
  const productOpts = products.filter((p) => p.isActive !== false);

  const covBits: [string, string | number][] = [
    ['Lenders approached', list.length], ['Live now', live.length], ['Lender rejected', rej.length],
    ['Customer dropped', custRej.length], ['Best sanction', best ? fmtA(best) : '—'],
    ['Median TAT', tats.length ? `${tats[Math.floor(tats.length / 2)]}d` : '—'],
    ['First login', firstLogin ? fmtD(firstLogin) : 'not logged'],
  ];

  const blurNum = (field: keyof ApiDeal) => (e: FocusEvent<HTMLInputElement>) => {
    const v = numOrNull(e.target.value);
    if (v !== d[field]) onPatchDeal({ [field]: v });
  };

  return (
    <div className="panel">
      {logOpen && (
        <LogFileModal
          deal={d} companyName={d.companyName} applications={list}
          lenders={lenders} products={products} isAdmin={isAdmin}
          onClose={() => setLogOpen(false)}
        />
      )}
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
        {productName(d.productId) || 'Deal'} <span className="mono" style={{ fontSize: 13, color: 'var(--mut)' }}>{fmtA(d.amountRequested)}</span>
        <span className="stpill" style={{ color: mand.c, background: mand.c + '1A', letterSpacing: 0, textTransform: 'none' }}>{mand.s} mandate</span>
        {isAdmin && (
          <select
            style={{ fontSize: 11, marginLeft: 'auto' }} value={d.assignedToId || ''}
            disabled={!users}
            title={users ? undefined : 'Team list unavailable'}
            onChange={(e) => onPatchDeal({ assignedToId: e.target.value || null })}
          >
            <option value="">Unassigned</option>
            {agentUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            {d.assignedToId && !agentUsers.some((u) => u.id === d.assignedToId) && <option value={d.assignedToId}>{assignedName}</option>}
          </select>
        )}
        {!isAdmin && (assignedName
          ? <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
              <span className="ownTag" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 9, border: '1px solid var(--line)', color: 'var(--mut)' }}>{d.assignedToId === currentUserId ? 'Yours' : assignedName}</span>
              {d.assignedToId === currentUserId && (
                <button
                  className="lnk" style={{ fontSize: 11, fontWeight: 400, letterSpacing: 0, textTransform: 'none' }} disabled={release.isPending}
                  onClick={() => { if (window.confirm('Hand this deal back to the unclaimed pool?')) release.mutate(d.id); }}
                >
                  Release
                </button>
              )}
            </span>
          : <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
              <span className="ownTag" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 9, border: '1px solid var(--line)', color: 'var(--amb)' }}>Unassigned</span>
              <button className="btn pri" style={{ fontSize: 11, letterSpacing: 0, textTransform: 'none' }} disabled={claim.isPending} onClick={() => claim.mutate(d.id)}>Claim</button>
            </span>)}
      </h3>

      <div style={{ padding: '0 17px 13px' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 9 }}>
          <button
            className="btn pri" disabled={!canLog} onClick={() => setLogOpen(true)}
            title={canLog ? undefined : 'Only the assigned agent or an admin can log files on this deal'}
          >
            <IconPlus />Add lenders
          </button>
          <button className="btn" disabled={!canLog} onClick={() => setLenderMsg('file_to_lender')}><IconSend />Send file to lender</button>
          <button className="btn" disabled={!canLog} onClick={() => setLenderMsg('lender_status')}><IconClock />Status update to lender</button>
          {lenderMsg && <LenderComposer dealId={d.id} kind={lenderMsg} onClose={() => setLenderMsg(null)} />}
          <button
            className="btn gh" style={{ marginLeft: 'auto' }}
            onClick={() => live.forEach((a) => changeStatus.mutate({ app: a, to: 'hold', reason: 'Parked all on hold' }))}
          >
            Park all on hold
          </button>
          {canLog && (
            <button
              className="btn gh" style={{ color: 'var(--red)' }} disabled={deleteDeal.isPending}
              title="Delete this deal and its lender files"
              onClick={() => {
                const label = productName(d.productId) || 'this deal';
                if (window.confirm(`Delete ${label}${list.length ? ` and its ${plural(list.length, 'lender file')}` : ''}? This can't be undone from the app.`)) deleteDeal.mutate(d.id);
              }}
            >
              <IconTrash />Delete deal
            </button>
          )}
        </div>
        <div className="covLine">
          {covBits.map(([l, v], i) => <span key={i}><b className="mono">{v}</b>{l}</span>)}
        </div>
      </div>

      <div style={{ padding: '0 0 4px' }}>
        <h3 style={{ fontSize: 12 }}>Lender files · {list.length}</h3>
        {list.length ? (
          <div className="tw" style={{ maxHeight: 'none', border: 'none', borderRadius: 0 }}>
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>Lender</th><th>Product</th><th>Stage</th>
                  <th style={{ textAlign: 'right' }}>Logged</th><th style={{ textAlign: 'right' }}>Sanctioned</th>
                  <th style={{ textAlign: 'right' }}>Disbursed</th><th>Next step</th><th style={{ textAlign: 'right' }}>File</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => {
                  const d2 = disbursedOf(a, disbByApp);
                  const open = !!expandedApp[a.id];
                  return (
                    <Fragment key={a.id}>
                      <tr style={{ cursor: 'pointer' }} onClick={() => navigate(`/file/${a.id}`)}>
                        <td style={{ minWidth: 150, fontWeight: 500 }} onClick={(e) => canLog && e.stopPropagation()}>
                          {canLog
                            ? <PickCell value={a.lenderId} options={lenderOpts} placeholder={appLender(a)} title="Change the lender on this file" onPick={(v) => v && onPatchApp(a, { lenderId: v })} />
                            : appLender(a)}
                        </td>
                        <td style={{ color: 'var(--mut)' }} onClick={(e) => canLog && e.stopPropagation()}>
                          {canLog
                            ? <PickCell value={a.productId} options={productOpts} placeholder={appProduct(a) || '—'} title="Change the product on this file" onPick={(v) => v && onPatchApp(a, { productId: v })} />
                            : appProduct(a) || '—'}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}><StageSelect status={a.status} short onChange={(v) => changeStatus.mutate({ app: a, to: v })} /></td>
                        <td className="mono" style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <EditableCell value={a.loggedAmount} type="num" onCommit={(v) => onPatchApp(a, { loggedAmount: numOrNull(v) })} />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <EditableCell value={a.sanctionedAmount} type="num" onCommit={(v) => onPatchApp(a, { sanctionedAmount: numOrNull(v) })} />
                        </td>
                        <td className="mono" style={{ textAlign: 'right', color: d2 ? 'var(--gold)' : 'var(--dim)' }}>{fmtA(d2)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <EditableCell value={a.nextAction} placeholder="add a step" muted width={130} onCommit={(v) => onPatchApp(a, { nextAction: strOrNull(v) })} />
                          {a.nextAction && <EditableCell value={a.nextActionDate} type="date" muted onCommit={(v) => onPatchApp(a, { nextActionDate: strOrNull(v) })} />}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <button className="rowOpen" title="Open this file" onClick={() => navigate(`/file/${a.id}`)}>Open<IconArrow /></button>
                          <button style={{ color: 'var(--dim)', marginLeft: 6 }} title="Dates, remarks, tranches" onClick={() => setExpandedApp((prev) => ({ ...prev, [a.id]: !prev[a.id] }))}>
                            {open ? <IconChevD /> : <IconChevR />}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={8} style={{ background: 'var(--raise)', padding: '11px 8px', height: 'auto' }}>
                            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, marginBottom: 8 }}>
                              <span><span className="lbl">Login </span>{fmtD(a.loginDate)}</span>
                              <span><span className="lbl">{a.status === 'rejected' ? 'Rejected ' : 'Sanctioned '}</span>{fmtD(a.outcomeDate)}</span>
                              {a.loginDate && a.outcomeDate && (
                                <span className="mono" style={{ color: 'var(--dim)' }}>
                                  TAT {Math.round((new Date(a.outcomeDate).getTime() - new Date(a.loginDate).getTime()) / DAY)}d
                                </span>
                              )}
                            </div>
                            <div style={{ marginBottom: 8 }}>
                              <span className="lbl">What the lender said </span>
                              <EditableCell value={a.lenderRemarks} placeholder="add a note" muted width={300} onCommit={(v) => onPatchApp(a, { lenderRemarks: strOrNull(v) })} />
                            </div>
                            <div>
                              <div className="lbl" style={{ marginBottom: 3 }}>Tranches</div>
                              <Tranches compact app={a} tranches={tranches.filter((t) => t.applicationId === a.id)} />
                            </div>
                            {canLog && (
                              <button
                                className="lnk" style={{ marginTop: 10, fontSize: 11, color: 'var(--red)' }} disabled={deleteApp.isPending}
                                onClick={() => { if (window.confirm(`Delete the ${appLender(a)} file? Use Park or Rejected instead if the lender simply said no.`)) deleteApp.mutate(a.id); }}
                              >
                                Delete this file
                              </button>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">Not logged with any lender yet.</div>}
      </div>

      {(rej.length + custRej.length > 0) && (
        <div style={{ padding: '10px 17px 4px', borderTop: '1px solid var(--line)' }}>
          <h3 style={{ fontSize: 12 }}>Did not proceed · {rej.length + custRej.length}</h3>
          {[...rej, ...custRej].map((a) => (
            <div key={a.id} style={{ padding: '8px 0', borderTop: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => navigate(`/file/${a.id}`)}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                <button className="heroLink">{appLender(a)}</button>
                <span style={{ fontSize: 11, color: stg(a.status).c }}>{stg(a.status).short}</span>
                <span className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dim)' }}>{fmtA(a.loggedAmount)}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--mut)', marginTop: 3, lineHeight: 1.5 }} onClick={(e) => e.stopPropagation()}>
                <EditableCell value={a.lenderRemarks} placeholder="why did they pass?" muted width={300} onCommit={(v) => onPatchApp(a, { lenderRemarks: strOrNull(v) })} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--line)' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontSize: 12 }} onClick={() => setMandOpen((o) => !o)}>
          <span style={{ color: 'var(--dim)' }}>{mandOpen ? <IconChevD /> : <IconChevR />}</span>
          Mandate
          {d.mandateFeePct != null && <span className="mono" style={{ letterSpacing: 0, textTransform: 'none', fontSize: 11, color: 'var(--dim)' }}>{d.mandateFeePct}% fee</span>}
          <span style={{ marginLeft: 'auto', fontSize: 11, letterSpacing: 0, textTransform: 'none', color: 'var(--dim)' }}>{mandOpen ? 'hide' : 'open'}</span>
        </h3>
        {mandOpen && (
          <div style={{ padding: '0 17px 15px' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 9 }}>
              <StatusSelect status={d.mandateStatus ?? 'pending'} list={MANDATE_ST} onChange={(v) => onPatchDeal({ mandateStatus: v })} />
              {d.mandateText ? (
                <>
                  <button className="btn" onClick={() => setMandateView('view')}>View</button>
                  <button className="btn" style={{ color: 'var(--gold)' }} disabled={!canLog} onClick={() => setMandateView('draft')}><IconSpark />Redraft</button>
                  <button className="btn" disabled={!canLog} onClick={() => setMandateSend({ kind: 'mandate', letter: d.mandateText! })}><IconMail />Email</button>
                </>
              ) : (
                <button className="btn" style={{ color: 'var(--gold)' }} disabled={!canLog} onClick={() => setMandateView('draft')}><IconSpark />Draft mandate</button>
              )}
              {d.mandateStatus === 'signed' && (
                <button className="btn pri" disabled={!canLog} onClick={() => setMandateSend({ kind: 'mandate_forward', letter: d.mandateText ?? '' })}><IconSend />Forward to lender</button>
              )}
              {mandateView && (
                <MandateModal
                  deal={d} company={{ name: d.companyName }} productName={productName(d.productId)} mode={mandateView} canEdit={canLog}
                  onEmail={(letter) => { setMandateView(null); setMandateSend({ kind: 'mandate', letter }); }}
                  onClose={() => setMandateView(null)}
                />
              )}
              {mandateSend && (
                <ComposeModal
                  title={mandateSend.kind === 'mandate' ? 'Email the mandate' : 'Forward the signed mandate'} who={d.companyName}
                  channels={['email']} initialKind={mandateSend.kind}
                  draft={(k) => (k === 'mandate'
                    ? mandateEmail({ company: { name: d.companyName }, letter: mandateSend.letter })
                    : mandateForward({
                      company: { name: d.companyName }, deal: d, productName: productName(d.productId),
                      lenders: live.map(appLender), letter: mandateSend.letter || null,
                    }))}
                  to={{ email: mandateSend.kind === 'mandate' ? companyEmail : lenderEmails(list, lenders).join(', ') }}
                  context={{ companyId: d.companyId, dealId: d.id }}
                  onClose={() => setMandateSend(null)}
                />
              )}
            </div>
            {(d.mandateApprovedAt || d.mandateSentAt || d.mandateFwdAt) && (
              <div className="mono" style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 9 }}>
                {[d.mandateApprovedAt && `drafted ${fmtD(d.mandateApprovedAt)}`, d.mandateSentAt && `sent ${fmtD(d.mandateSentAt)}`, d.mandateFwdAt && `forwarded ${fmtD(d.mandateFwdAt)}`].filter(Boolean).join(' · ')}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <label style={{ display: 'block' }}>
                <div className="lbl">Fee %</div>
                <input key={`fee-${d.mandateFeePct}`} type="number" step={0.05} defaultValue={d.mandateFeePct ?? ''} onBlur={blurNum('mandateFeePct')} style={{ width: '100%', marginTop: 4 }} />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Signed on</div>
                <input type="date" value={d.mandateDate ?? ''} onChange={(e) => onPatchDeal({ mandateDate: strOrNull(e.target.value) })} style={{ width: '100%', marginTop: 4 }} />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Validity (months)</div>
                <input key={`val-${d.mandateValidityMonths}`} type="number" defaultValue={d.mandateValidityMonths ?? ''} onBlur={blurNum('mandateValidityMonths')} style={{ width: '100%', marginTop: 4 }} />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Minimum fee</div>
                <input key={`min-${d.mandateMinFee}`} type="number" defaultValue={d.mandateMinFee ?? ''} onBlur={blurNum('mandateMinFee')} style={{ width: '100%', marginTop: 4 }} />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Fee payable on</div>
                <select value={d.mandateTrigger || 'disbursement'} onChange={(e) => onPatchDeal({ mandateTrigger: e.target.value })} style={{ width: '100%', marginTop: 4 }}>
                  {MAND_TRIG.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Scope</div>
                <select value={d.mandateExclusive || 'Non-exclusive'} onChange={(e) => onPatchDeal({ mandateExclusive: e.target.value })} style={{ width: '100%', marginTop: 4 }}>
                  {MAND_EXCL.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
            </div>
            {d.mandateDate && d.mandateValidityMonths && (() => {
              const exp = new Date(d.mandateDate!);
              exp.setMonth(exp.getMonth() + d.mandateValidityMonths!);
              const dl = Math.round((exp.getTime() - Date.now()) / DAY);
              return (
                <div className="mono" style={{ fontSize: 11, marginTop: 8, color: dl < 0 ? 'var(--red)' : dl <= 30 ? 'var(--gold)' : 'var(--dim)' }}>
                  {dl < 0 ? `Mandate expired ${-dl}d ago` : `Mandate valid — ${dl}d left`}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      <div style={{ borderTop: '1px solid var(--line)', padding: '10px 17px 4px' }}>
        <h3 style={{ fontSize: 12, marginBottom: 6 }}>Details</h3>
        <div className="dRow"><span className="dK">Requirement</span><span className="dV"><EditableCell value={d.amountRequested} type="num" placeholder="add amount" onCommit={(v) => onPatchDeal({ amountRequested: numOrNull(v) })} /></span></div>
        <div className="dRow"><span className="dK">Product</span><span className="dV">
          <select className="q" value={d.productId ?? ''} onChange={(e) => onPatchDeal({ productId: e.target.value || null })}>
            <option value="">—</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </span></div>
        <div className="dRow"><span className="dK">Existing lender</span><span className="dV">
          <PickCell
            value={d.existingLenderId} options={lenderOpts} placeholder="none on file" blankLabel="None"
            title="Who the customer banks with today" onPick={(v) => onPatchDeal({ existingLenderId: v })}
          />
          {existingLenderName && (
            <button className="lnk" style={{ fontSize: 11, marginLeft: 6 }} onClick={() => navigate(`/lenders/${encodeURIComponent(existingLenderName)}`)}>open</button>
          )}
        </span></div>
        <div className="dRow"><span className="dK">Referred by</span><span className="dV"><EditableCell value={d.referrer} placeholder="add source" width={150} onCommit={(v) => onPatchDeal({ referrer: strOrNull(v) })} /></span></div>
        <div className="dRow"><span className="dK">Update cadence</span><span className="dV">
          <select className="q" value={d.cadence || 'off'} onChange={(e) => onPatchDeal({ cadence: e.target.value })}>
            {CADENCE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <span style={{ fontSize: 11, color: 'var(--dim)', marginLeft: 6 }}>
            {cadenceOf({ cadence: d.cadence ?? undefined }).why}{cadenceOf({ cadence: d.cadence ?? undefined }).days ? ` · every ${cadenceOf({ cadence: d.cadence ?? undefined }).days}d` : ''}
            {d.lastStatusAt ? ` · last update ${fmtD(d.lastStatusAt)}` : ''}
          </span>
        </span></div>
        <div className="dRow"><span className="dK">Renewal</span><span className="dV">
          <EditableCell value={d.renewalDate} type="date" placeholder="add date" onCommit={(v) => onPatchDeal({ renewalDate: strOrNull(v) })} />
          <select className="q" style={{ fontSize: 12, marginLeft: 6 }} value={d.renewalStatus ?? ''} onChange={(e) => onPatchDeal({ renewalStatus: e.target.value || null })}>
            <option value="">—</option>
            {REN_ST.map((p) => <option key={p}>{p}</option>)}
          </select>
        </span></div>
        <div className="dRow"><span className="dK">Drive folder</span><span className="dV">
          {d.driveFolderUrl
            ? <a href={d.driveFolderUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>Open folder ↗</a>
            : <span style={{ color: 'var(--dim)', fontSize: 12 }}>not linked</span>}
          {driveStatus.data?.enabled && (
            <button
              className="lnk" style={{ fontSize: 12, marginLeft: 10 }} disabled={ensureDrive.isPending}
              title={d.driveFolderUrl ? 'Add folders for documents added to the checklist since' : 'Make a folder with a subfolder per document and share it with the customer'}
              onClick={() => ensureDrive.mutate(d.id)}
            >
              {ensureDrive.isPending ? 'Working…' : d.driveFolderUrl ? 'Refresh folders' : 'Create Drive folder'}
            </button>
          )}
        </span></div>
        <div style={{ margin: '12px 0' }}>
          <div className="lbl" style={{ marginBottom: 5 }}>Remarks</div>
          <textarea
            key={`rem-${d.remarks ?? ''}`} rows={3} defaultValue={d.remarks ?? ''}
            placeholder="what you need to remember about this deal" style={{ width: '100%', resize: 'vertical', fontSize: 12 }}
            onBlur={(e) => { const v = strOrNull(e.target.value); if (v !== d.remarks) onPatchDeal({ remarks: v }); }}
          />
        </div>
      </div>

      {(() => {
        const ev: [string, string, string, string, string?][] = [];
        ev.push([d.createdAt, 'Deal opened', '', '#6B7684']);
        list.forEach((a) => {
          const lName = appLender(a);
          if (a.loginDate) ev.push([a.loginDate, `Logged with ${lName}`, `${appProduct(a) || '—'} · ${fmtA(a.loggedAmount)}`, '#1F8DA3', a.id]);
          if (a.outcomeDate) ev.push([a.outcomeDate, a.status === 'rejected' ? `Rejected by ${lName}` : a.status === 'custrej' ? `Dropped — ${lName}` : `Decision from ${lName}`, a.sanctionedAmount ? `sanctioned ${fmtA(a.sanctionedAmount)}` : '', stg(a.status).c, a.id]);
          if (a.status === 'disbursed' && a.stageAt) ev.push([a.stageAt, `Disbursed by ${lName}`, fmtA(disbursedOf(a, disbByApp)), '#B7860B', a.id]);
        });
        const KIND_LABEL: Record<string, string> = {
          docs: 'Documents chased', status: 'Status update sent', nudge: 'Follow-up sent', file_to_lender: 'File sent',
          lender_status: 'Status asked', mandate: 'Mandate emailed', mandate_forward: 'Mandate forwarded', other: 'Message sent',
        };
        messages.forEach((m) => {
          const lender = m.lenderId ? lenders.find((l) => l.id === m.lenderId)?.name : null;
          ev.push([m.createdAt, `${KIND_LABEL[m.kind] ?? 'Message sent'}${lender ? ` to ${lender}` : ''}`, `${m.channel === 'whatsapp' ? 'WhatsApp' : 'Email'} · ${m.recipient ?? ''}`, '#3F6E8C', m.applicationId ?? undefined]);
        });
        const logged = new Set(messages.map((m) => m.kind));
        ([['mandateApprovedAt', 'Mandate drafted', ''], ['mandateSentAt', 'Mandate sent to customer', 'mandate'], ['mandateDate', 'Mandate signed', ''], ['mandateFwdAt', 'Mandate forwarded to lender', 'mandate_forward']] as const)
          .forEach(([k, l, kind]) => { if (d[k] && !(kind && logged.has(kind))) ev.push([d[k] as string, l, '', '#0E8A80']); });
        ev.sort((x, y) => new Date(y[0]).getTime() - new Date(x[0]).getTime());
        const show = historyOpen ? ev : ev.slice(0, 8);
        return (
          <div style={{ borderTop: '1px solid var(--line)' }}>
            <h3 style={{ fontSize: 12 }}>History · {ev.length} events</h3>
            <div style={{ padding: '4px 0 12px' }}>
              {show.map(([dt, l, s, col, aid], i) => (
                <div key={i} className={`tl${aid ? ' clk' : ''}`} onClick={aid ? () => navigate(`/file/${aid}`) : undefined}>
                  <span className="d mono">{fmtD(dt)}</span>
                  <span className="b"><i style={{ background: col }} /></span>
                  <span style={{ flex: 1 }}>
                    <div>{l}</div>
                    {s && <div style={{ fontSize: 11, color: 'var(--dim)' }}>{s}</div>}
                  </span>
                </div>
              ))}
              {ev.length > 8 && (
                <button className="li" style={{ justifyContent: 'center', color: 'var(--mut)', fontSize: 11, padding: 7 }} onClick={() => setHistoryOpen((o) => !o)}>
                  {historyOpen ? 'Show less' : `Show all ${ev.length} events`}
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default CustomerDetail;
