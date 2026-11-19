import { useMemo, useState, type FC } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { fmtA, fmtD, MANDATE_ST, stg } from '../types/pipeline';
import { LAGR_ST } from '../types/lender';
import { StageSelect } from '../components/customers/Stageselect';
import { IconArrow, IconBank, IconFile, IconMail, IconClock, IconPlus, IconTrash, IconWhatsapp } from '../components/icons/icon';
import { useAuth } from '../context/AuthContext';
import { CommonActions } from '../components/shared/CommonActions';
import { CustomerComposer, LenderComposer } from '../components/shared/Composers';
import { errorMessage } from '../lib/api';
import { disbursedByApp, disbursedOf, useApplication, useApplications, useDeals, useDisbursements, useLenders, useProducts } from '../lib/queries';
import { Tranches } from '../components/shared/Tranches';
import { PickCell } from '../components/shared/PickCell';
import { canTransition, numOrNull, strOrNull, useChangeApplicationStatus, useDeleteApplication, useUpdateApplication } from '../lib/mutations';

const NEXT_STEPS: Record<string, { label: string; to: string }[]> = {
  meeting: [{ label: 'Mandate signed', to: 'mandate' }, { label: 'Not interested', to: 'custrej' }],
  mandate: [{ label: 'Mandate signed', to: 'docs' }, { label: 'Not interested', to: 'custrej' }],
  docs: [{ label: 'Docs complete', to: 'login' }, { label: 'Park', to: 'hold' }],
  login: [{ label: 'Awaiting feedback', to: 'feedback' }, { label: 'Rejected', to: 'rejected' }],
  feedback: [{ label: 'Queries raised', to: 'queries' }, { label: 'Sanctioned', to: 'sanction' }, { label: 'Rejected', to: 'rejected' }],
  queries: [{ label: 'Queries answered', to: 'feedback' }, { label: 'PD call set', to: 'pd' }, { label: 'Rejected', to: 'rejected' }],
  pd: [{ label: 'PD done', to: 'sanction' }, { label: 'Rejected', to: 'rejected' }],
  legal: [{ label: 'Vetting done', to: 'sanction' }, { label: 'Park', to: 'hold' }],
  sanction: [{ label: 'Term sheet in', to: 'ts' }, { label: 'Rejected', to: 'rejected' }, { label: 'Park', to: 'hold' }],
  ts: [{ label: 'TS accepted', to: 'disbpend' }, { label: 'Customer dropped', to: 'custrej' }],
  disbpend: [{ label: 'Money received', to: 'disbursed' }, { label: 'Park', to: 'hold' }],
};

const tomorrowISO = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

export const FileDetail: FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const appQ = useApplication(id);
  const appsQ = useApplications();
  const dealsQ = useDeals();
  const lendersQ = useLenders();
  const productsQ = useProducts();
  const disbQ = useDisbursements();

  const updateApp = useUpdateApplication();
  const changeStatus = useChangeApplicationStatus();
  const deleteApp = useDeleteApplication();
  const [custMsg, setCustMsg] = useState<'whatsapp' | 'email' | null>(null);
  const [lenderMsg, setLenderMsg] = useState<'file_to_lender' | 'lender_status' | null>(null);
  const { currentUser } = useAuth();

  const a = appQ.data;
  const deal = a ? dealsQ.data?.find((d) => d.id === a.dealId) : undefined;
  const l = a ? lendersQ.data?.find((x) => x.id === a.lenderId) : undefined;
  const sibs = useMemo(() => (a ? (appsQ.data ?? []).filter((x) => x.dealId === a.dealId && x.id !== a.id) : []), [appsQ.data, a]);

  const queries = [appQ, appsQ, dealsQ, lendersQ, productsQ, disbQ];
  const notFound = axios.isAxiosError(appQ.error) && appQ.error.response?.status === 404;
  const failed = !notFound ? queries.find((q) => q.isError) : undefined;

  if (notFound || (a && dealsQ.data && !deal)) {
    return (
      <>
        <div className="top"><div><h1>File</h1></div></div>
        <div className="body"><div className="empty">File not found.</div></div>
      </>
    );
  }
  if (failed) {
    return (
      <>
        <div className="top"><div><h1>File</h1></div></div>
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load this file: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (!a || !deal || queries.some((q) => q.isPending)) {
    return (
      <>
        <div className="top"><div><h1>File</h1></div></div>
        <div className="body"><div className="empty">Loading file…</div></div>
      </>
    );
  }

  const tat = a.loginDate && a.outcomeDate ? Math.round((new Date(a.outcomeDate).getTime() - new Date(a.loginDate).getTime()) / 86400000) : null;
  const lenderName = a.lenderName || l?.name || 'Unassigned';
  const dealProduct = productsQ.data?.find((p) => p.id === deal.productId)?.name;
  const tranches = (disbQ.data ?? []).filter((d) => d.applicationId === a.id);
  const disbursed = disbursedOf(a, disbursedByApp(tranches));
  const mand = MANDATE_ST.find((m) => m.id === deal.mandateStatus) || MANDATE_ST[0];
  const agr = LAGR_ST.find((m) => m.id === (l?.agrStatus || 'pending')) || LAGR_ST[0];
  const steps = (NEXT_STEPS[a.status] || []).filter((s) => canTransition(a.status, s.to, a.holdFromStatus));
  const snoozed = a.snoozeUntil && a.snoozeUntil >= new Date().toISOString().slice(0, 10);

  const patch = (changes: Parameters<typeof updateApp.mutate>[0]['changes']) => updateApp.mutate({ app: a, changes });
  const canWork = currentUser?.role === 'ADMIN' || deal.assignedToId === currentUser?.id;
  const move = (to: string) => { if (to !== a.status) changeStatus.mutate({ app: a, to }); };

  return (
    <>
      <div className="top">
        <div><h1>{deal.companyName} × {lenderName}</h1><div className="subT">{a.productName || '—'}</div></div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          {canWork && (
            <button
              className="btn gh" style={{ color: 'var(--red)' }} disabled={deleteApp.isPending}
              onClick={() => {
                if (window.confirm(`Delete the ${lenderName} file for ${deal.companyName}? Use Park or Rejected instead if the lender simply said no.`)) {
                  navigate(`/customers/${deal.companyId}`);
                  deleteApp.mutate(a.id);
                }
              }}
            >
              <IconTrash />Delete file
            </button>
          )}
          <CommonActions />
        </div>
      </div>

      {custMsg && <CustomerComposer companyId={deal.companyId} dealId={deal.id} kind="status" channel={custMsg} onClose={() => setCustMsg(null)} />}
      {lenderMsg && <LenderComposer dealId={deal.id} applicationId={a.id} kind={lenderMsg} onClose={() => setLenderMsg(null)} />}
      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="pairRow">
            <div className="pairCard" onClick={() => navigate(`/customers/${deal.companyId}`)} style={{ cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="lbl">Customer</span>
                <span className="openTag">Open customer<IconArrow /></span>
              </div>
              <div className="pn">{deal.companyName}</div>
              <div className="ps">{dealProduct || '—'}{deal.amountRequested ? ` · needs ${fmtA(deal.amountRequested)}` : ''}{deal.referrer ? ` · via ${deal.referrer}` : ''}</div>
              <div className="ps" style={{ marginTop: 5, color: mand.c }}>Mandate {mand.s.toLowerCase()}</div>
              <div className="pairActs">
                <button className="pAct" onClick={(e) => { e.stopPropagation(); navigate(`/customers/${deal.companyId}`); }}>Customer page</button>
                <button className="pAct" disabled={!canWork} onClick={(e) => { e.stopPropagation(); setCustMsg('whatsapp'); }}><IconWhatsapp />WhatsApp</button>
                <button className="pAct" disabled={!canWork} onClick={(e) => { e.stopPropagation(); setCustMsg('email'); }}><IconMail />Email</button>
              </div>
            </div>

            <div className="pairMid">
              <span className="stpill" style={{ color: stg(a.status).c, background: stg(a.status).c + '14' }}>
                <i style={{ width: 6, height: 6, borderRadius: '50%', background: stg(a.status).c }} />{stg(a.status).name}
              </span>
              <div className="mono" style={{ fontSize: 20, fontWeight: 600, marginTop: 9, color: disbursed ? 'var(--gold)' : undefined }}>
                {fmtA(a.sanctionedAmount || a.loggedAmount)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>
                {disbursed ? `${fmtA(disbursed)} disbursed` : a.sanctionedAmount ? 'sanctioned' : 'logged'}
              </div>
            </div>

            <div className="pairCard" onClick={() => l && navigate(`/lenders/${encodeURIComponent(l.name)}`)} style={{ cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="lbl">Lender</span>
                <span className="openTag">Open lender<IconArrow /></span>
              </div>
              <div className="pn">{lenderName}</div>
              <div className="ps">{l?.spoc || 'no SPOC on record'}{l?.payoutPct ? ` · ${l.payoutPct}% payout` : ''}</div>
              <div className="ps" style={{ marginTop: 5, color: agr.c }}>Empanelment {agr.s.toLowerCase()}</div>
              <div className="pairActs">
                <button className="pAct" onClick={(e) => { e.stopPropagation(); l && navigate(`/lenders/${encodeURIComponent(l.name)}`); }}><IconBank />Lender page</button>
                <button className="pAct" onClick={(e) => e.stopPropagation()}><IconFile />Agreement</button>
                <button className="pAct" disabled={!canWork} onClick={(e) => { e.stopPropagation(); setLenderMsg('file_to_lender'); }}><IconMail />Email docs to {lenderName}</button>
                <button className="pAct" disabled={!canWork} onClick={(e) => { e.stopPropagation(); setLenderMsg('lender_status'); }}><IconClock />Status update to {lenderName}</button>
                <button className="pAct" onClick={(e) => { e.stopPropagation(); navigate(`/customers/${deal.companyId}`); }}><IconPlus />Another lender</button>
              </div>
            </div>
          </div>

          <div className="panel">
            <div style={{ padding: '14px 17px', display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="lbl" style={{ marginRight: 2 }}>Next step</span>
              {steps.map((s) => (
                <button
                  key={s.to}
                  className={s.to === 'disbursed' ? 'step go' : ['rejected', 'custrej'].includes(s.to) ? 'step no' : 'step'}
                  disabled={changeStatus.isPending}
                  onClick={() => move(s.to)}
                >
                  {s.label}
                </button>
              ))}
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                {snoozed && <span style={{ fontSize: 11, color: 'var(--dim)' }}>hidden until {fmtD(a.snoozeUntil)}</span>}
                <button
                  className="quiet" title="Not today — hide until tomorrow" aria-label="Not today — hide until tomorrow"
                  onClick={() => patch({ snoozeUntil: tomorrowISO() })}
                ><IconClock /></button>
              </span>
            </div>
            <div style={{ padding: '0 17px 15px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 9 }}>
              <label style={{ display: 'block' }}>
                <div className="lbl">Stage</div>
                <div style={{ marginTop: 4 }}><StageSelect status={a.status} onChange={move} /></div>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Product</div>
                <div style={{ marginTop: 6 }}>
                  <PickCell
                    value={a.productId} options={(productsQ.data ?? []).filter((p) => p.isActive !== false)} placeholder={a.productName || '—'}
                    disabled={!canWork} title="Correct the product this file was logged under" onPick={(v) => v && patch({ productId: v })}
                  />
                </div>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Lender</div>
                <div style={{ marginTop: 6 }}>
                  <PickCell
                    value={a.lenderId} options={[...(lendersQ.data ?? [])].sort((x, y) => x.name.localeCompare(y.name))} placeholder={lenderName}
                    disabled={!canWork} title="Correct the lender this file is with" onPick={(v) => v && patch({ lenderId: v })}
                  />
                </div>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Logged amount</div>
                <input
                  key={`log-${a.loggedAmount}`} type="number" defaultValue={a.loggedAmount ?? ''}
                  onBlur={(e) => { const v = numOrNull(e.target.value); if (v !== a.loggedAmount) patch({ loggedAmount: v }); }}
                  style={{ width: '100%', marginTop: 4 }}
                />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Sanctioned</div>
                <input
                  key={`sanc-${a.sanctionedAmount}`} type="number" defaultValue={a.sanctionedAmount ?? ''}
                  onBlur={(e) => { const v = numOrNull(e.target.value); if (v !== a.sanctionedAmount) patch({ sanctionedAmount: v }); }}
                  style={{ width: '100%', marginTop: 4 }}
                />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Login date</div>
                <div style={{ marginTop: 8, fontSize: 13 }}>{fmtD(a.loginDate)}</div>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">{a.status === 'rejected' ? 'Rejected on' : 'Sanction / decision date'}</div>
                <div style={{ marginTop: 8, fontSize: 13 }}>{fmtD(a.outcomeDate)}</div>
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">Next action</div>
                <input
                  key={`na-${a.nextAction ?? ''}`} defaultValue={a.nextAction ?? ''} placeholder="what moves this forward"
                  onBlur={(e) => { const v = strOrNull(e.target.value); if (v !== a.nextAction) patch({ nextAction: v }); }}
                  style={{ width: '100%', marginTop: 4 }}
                />
              </label>
              <label style={{ display: 'block' }}>
                <div className="lbl">On</div>
                <input type="date" value={a.nextActionDate ?? ''} onChange={(e) => patch({ nextActionDate: strOrNull(e.target.value) })} style={{ width: '100%', marginTop: 4 }} />
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block' }}>
                  <div className="lbl">What the lender said</div>
                  <textarea
                    key={`rem-${a.lenderRemarks ?? ''}`} rows={3} defaultValue={a.lenderRemarks ?? ''} placeholder="queries, conditions, why they passed"
                    onBlur={(e) => { const v = strOrNull(e.target.value); if (v !== a.lenderRemarks) patch({ lenderRemarks: v }); }}
                    style={{ width: '100%', marginTop: 4, resize: 'vertical' }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="recGrid" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 13, alignItems: 'start' }}>
            <div className="panel">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                Money released
                {a.sanctionedAmount != null && disbursed < a.sanctionedAmount && (
                  <span className="mono" style={{ letterSpacing: 0, textTransform: 'none', fontSize: 11, color: 'var(--amber)' }}>
                    {fmtA(a.sanctionedAmount - disbursed)} still to draw
                  </span>
                )}
              </h3>
              <div style={{ padding: '0 17px 15px' }}>
                {!tranches.length && disbursed > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--dim)', marginBottom: 6 }}>
                    Marked disbursed on {fmtD(a.stageAt)} — {fmtA(disbursed)}, with no tranches on record.
                  </div>
                )}
                <Tranches app={a} tranches={tranches} emptyText={disbursed > 0 ? '' : undefined} />
              </div>
            </div>

            <div className="panel">
              <h3>Same deal, other lenders · {sibs.length}</h3>
              {sibs.length ? sibs.map((x) => (
                <div key={x.id} className="li" onClick={() => navigate(`/file/${x.id}`)} style={{ cursor: 'pointer' }}>
                  <span className="stpill" style={{ color: stg(x.status).c, background: stg(x.status).c + '14', flex: '0 0 auto' }}>{stg(x.status).short}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <button className="hname" onClick={(e) => { e.stopPropagation(); if (x.lenderName) navigate(`/lenders/${encodeURIComponent(x.lenderName)}`); }}>{x.lenderName || 'Unassigned'}</button>
                    <div className="hsub">{x.productName || '—'}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 12 }}>{fmtA(x.sanctionedAmount || x.loggedAmount)}</span>
                </div>
              )) : <div className="empty">This is the only lender on this deal.</div>}
              {tat != null && (
                <div style={{ padding: '10px 17px', borderTop: '1px solid var(--line)', fontSize: 11, color: 'var(--dim)' }}>
                  Turnaround on this file: <b className="mono" style={{ color: 'var(--text)' }}>{tat} days</b> from login to decision
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default FileDetail;
