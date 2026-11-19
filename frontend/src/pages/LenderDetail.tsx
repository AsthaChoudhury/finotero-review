import { useMemo, useState, type FC, type FocusEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fmtA, fmtD, isSettled, stg } from '../types/pipeline';
import { LAGR_ST } from '../types/lender';
import { StatusSelect } from '../components/shared/StatusSelect';
import { DocChips } from '../components/shared/DocChips';
import { CommonActions } from '../components/shared/CommonActions';
import { LenderComposer } from '../components/shared/Composers';
import { IconMail, IconChevR, IconChevD, IconDrive } from '../components/icons/icon';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import {
  disbursedByApp, disbursedOf, lenderDocProgress, useAllLenderDocuments, useApplications, useChecklistItems, useDisbursements,
  useLenders, type ApiLender,
} from '../lib/queries';
import { numOrNull, strOrNull, useSetLenderDocumentStatus, useUpdateLender, useUpdateLenderContact } from '../lib/mutations';

const DAY = 86400000;

export const LenderDetail: FC = () => {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';

  const lendersQ = useLenders();
  const appsQ = useApplications();
  const checklistQ = useChecklistItems();
  const docsQ = useAllLenderDocuments();
  const disbQ = useDisbursements();
  const updateLender = useUpdateLender();
  const updateContact = useUpdateLenderContact();
  const setDocStatus = useSetLenderDocumentStatus();
  const [agrOpen, setAgrOpen] = useState(false);
  const [fileMsg, setFileMsg] = useState<{ dealId: string; applicationId: string } | null>(null);

  const lender = lendersQ.data?.find((l) => l.name === name);
  const files = useMemo(() => (lender ? (appsQ.data ?? []).filter((a) => a.lenderId === lender.id) : []), [appsQ.data, lender]);

  const header = (title: string) => (
    <div className="top">
      <div><h1>{title}</h1><div className="subT">Lender relationship</div></div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
        <CommonActions />
      </div>
    </div>
  );

  const queries = [lendersQ, appsQ, checklistQ, docsQ, disbQ];
  const failed = queries.find((q) => q.isError);
  if (failed) {
    return (
      <>
        {header(name)}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load this lender: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header(name)}<div className="body"><div className="empty">Loading lender…</div></div></>;
  }
  if (!lender) {
    return <>{header(name)}<div className="body"><div className="empty">Lender not found.</div></div></>;
  }

  const patch = (changes: Partial<ApiLender>) => updateLender.mutate({ lender, changes });
  const blurText = (field: 'spoc' | 'email') => (e: FocusEvent<HTMLInputElement>) => {
    const v = strOrNull(e.target.value);
    if (v !== lender[field]) updateContact.mutate({ lender, changes: { [field]: v } });
  };
  const blurNum = (field: 'payoutPct' | 'agrValidityM') => (e: FocusEvent<HTMLInputElement>) => {
    const v = numOrNull(e.target.value);
    if (v !== lender[field]) patch({ [field]: v });
  };

  const docs = lenderDocProgress(checklistQ.data ?? [], (docsQ.data ?? []).filter((d) => d.lenderId === lender.id));
  const onSetDocStatus = (docName: string, status: string) => {
    const item = docs.need.find((i) => i.docName === docName);
    if (!item) return;
    const existing = docsQ.data?.find((d) => d.lenderId === lender.id && d.checklistItemId === item.id);
    if (existing?.status === status) return;
    setDocStatus.mutate({ lenderId: lender.id, checklistItemId: item.id, status, existing });
  };

  const live = files.filter((a) => !isSettled(a.status));
  const disbByApp = disbursedByApp(disbQ.data);
  const disb = files.reduce((s, a) => s + disbursedOf(a, disbByApp), 0);
  const sanc = files.reduce((s, a) => s + (a.sanctionedAmount || 0), 0);
  const logged = files.reduce((s, a) => s + (a.loggedAmount || 0), 0);
  const tats = files.filter((a) => a.loginDate && a.outcomeDate).map((a) => Math.round((new Date(a.outcomeDate!).getTime() - new Date(a.loginDate!).getTime()) / DAY));
  const tat = tats.length ? Math.round(tats.reduce((x, y) => x + y, 0) / tats.length) : null;
  const won = files.filter((a) => a.status === 'disbursed').length;
  const lost = files.filter((a) => ['rejected', 'custrej'].includes(a.status)).length;
  const st = LAGR_ST.find((m) => m.id === (lender.agrStatus || 'pending')) || LAGR_ST[0];

  const kpis: [string, string | number, string, string?][] = [
    ['Files', files.length, `${live.length} live now`],
    ['Logged', fmtA(logged), 'value you have put in front of them'],
    ['Sanctioned', fmtA(sanc), `${won} won · ${lost} lost`, '#9C8420'],
    ['Disbursed', fmtA(disb), 'money actually released', 'var(--gold)'],
    ['Avg TAT', tat != null ? `${tat}d` : '—', 'login to outcome', tat != null && tat > 30 ? 'var(--red)' : undefined],
    ['Agreement', st.s, lender.payoutPct ? `${lender.payoutPct}% payout` : 'no payout agreed yet', st.c],
  ];

  return (
    <>
      {fileMsg && <LenderComposer dealId={fileMsg.dealId} applicationId={fileMsg.applicationId} kind="file_to_lender" onClose={() => setFileMsg(null)} />}
      {header(lender.name)}

      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="kpis">
            {kpis.map(([l, v, s, c], i) => (
              <div className="kpi" key={i}>
                <div className="lbl">{l}</div>
                <div className="v mono" style={c ? { color: c, fontSize: 20 } : undefined}>{v}</div>
                <div className="s">{s}</div>
              </div>
            ))}
          </div>

          <div className="recGrid" style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 13, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="panel">
                <h3>Files with {lender.name}</h3>
                {files.length ? (
                  <div className="tw" style={{ maxHeight: 'none', border: 'none', borderRadius: 0 }}>
                    <table style={{ minWidth: 560 }}>
                      <thead>
                        <tr>
                          <th>Customer</th><th>Product</th><th>Stage</th>
                          <th style={{ textAlign: 'right' }}>Logged</th><th style={{ textAlign: 'right' }}>Sanctioned</th>
                          <th>Login</th><th style={{ textAlign: 'right' }}>Email</th>
                        </tr>
                      </thead>
                      <tbody>
                        {files.map((a) => (
                          <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/file/${a.id}`)}>
                            <td style={{ fontWeight: 500 }}>
                              <button className="heroLink" onClick={(e) => { e.stopPropagation(); navigate(`/customers/${a.companyId}`); }}>{a.companyName}</button>
                            </td>
                            <td>{a.productName || '—'}</td>
                            <td style={{ color: stg(a.status).c }}>{stg(a.status).short}</td>
                            <td className="mono" style={{ textAlign: 'right' }}>{fmtA(a.loggedAmount)}</td>
                            <td className="mono" style={{ textAlign: 'right' }}>{fmtA(a.sanctionedAmount)}</td>
                            <td>{fmtD(a.loginDate)}</td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                              <button className="gearbtn" title={`Email documents to ${lender.name}`} aria-label={`Email documents to ${lender.name}`} onClick={() => setFileMsg({ dealId: a.dealId, applicationId: a.id })}><IconMail /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <div className="empty">No files logged with this lender yet.</div>}
              </div>

              <div className="panel">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  Empanelment documents
                  {docs.need.length > 0 && <span className="mono" style={{ letterSpacing: 0, textTransform: 'none', fontSize: 11, color: 'var(--amber)' }}>{docs.inHand.length} of {docs.need.length} in hand</span>}
                </h3>
                <div style={{ padding: '0 17px 15px' }}>
                  {docs.need.length ? (
                    <>
                      <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 9 }}>Tick or cross to set a status; click a name to open its file.</div>
                      <DocChips need={docs.names} records={docs.records} listName={`${lender.name} empanelment documents`} onSetStatus={onSetDocStatus} />
                      {!docs.inHand.length && (
                        <div className="docHint" style={{ marginTop: 11 }}>
                          <IconDrive />
                          <div style={{ flex: 1 }}>Nothing on file for this lender yet. The signed agreement, payout grid and empanelment certificate belong here.</div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--dim)' }}>No lender document checklist is set up yet. An admin can add one in Settings.</div>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="panel">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }} onClick={() => setAgrOpen((o) => !o)}>
                  <span style={{ color: 'var(--dim)' }}>{agrOpen ? <IconChevD /> : <IconChevR />}</span>
                  Empanelment agreement
                  <span className="stpill" style={{ color: st.c, background: st.c + '1A', letterSpacing: 0, textTransform: 'none' }}>{st.s}</span>
                  {lender.payoutPct != null && <span className="mono" style={{ letterSpacing: 0, textTransform: 'none', fontSize: 11, color: 'var(--dim)' }}>{lender.payoutPct}% payout</span>}
                  <span style={{ marginLeft: 'auto', fontSize: 11, letterSpacing: 0, textTransform: 'none', color: 'var(--dim)' }}>{agrOpen ? 'hide' : 'open'}</span>
                </h3>
                {agrOpen && (
                  <div style={{ padding: '0 17px 15px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 9 }}>
                      {isAdmin
                        ? <StatusSelect status={lender.agrStatus || 'pending'} list={LAGR_ST} onChange={(v) => patch({ agrStatus: v })} />
                        : <span style={{ fontSize: 12, color: st.c }}>{st.n}</span>}
                      {/* TODO: add a "Draft agreement" / "Redraft" button here once the AI-drafting flow
                          (genmand() in the HTML) is built; it was removed so the screen has no dead buttons. */}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
                      <label style={{ display: 'block' }}>
                        <div className="lbl">Payout %</div>
                        <input key={`pay-${lender.payoutPct}`} type="number" step={0.05} defaultValue={lender.payoutPct ?? ''} disabled={!isAdmin} onBlur={blurNum('payoutPct')} style={{ width: '100%', marginTop: 4 }} />
                      </label>
                      <label style={{ display: 'block' }}>
                        <div className="lbl">Signed on</div>
                        <input type="date" value={lender.agrDate ?? ''} disabled={!isAdmin} onChange={(e) => patch({ agrDate: strOrNull(e.target.value) })} style={{ width: '100%', marginTop: 4 }} />
                      </label>
                      <label style={{ display: 'block' }}>
                        <div className="lbl">Validity (months)</div>
                        <input key={`val-${lender.agrValidityM}`} type="number" defaultValue={lender.agrValidityM ?? ''} disabled={!isAdmin} onBlur={blurNum('agrValidityM')} style={{ width: '100%', marginTop: 4 }} />
                      </label>
                    </div>
                    {lender.agrDate && lender.agrValidityM && (() => {
                      const exp = new Date(lender.agrDate);
                      exp.setMonth(exp.getMonth() + lender.agrValidityM);
                      const dl = Math.round((exp.getTime() - Date.now()) / DAY);
                      return (
                        <div className="mono" style={{ fontSize: 11, marginTop: 8, color: dl < 0 ? 'var(--red)' : dl <= 30 ? 'var(--gold)' : 'var(--dim)' }}>
                          {dl < 0 ? `Agreement expired ${-dl}d ago` : `Agreement valid — ${dl}d left`}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              <div className="panel">
                <h3>Who you deal with</h3>
                <div style={{ padding: '0 17px 15px', display: 'grid', gap: 9 }}>
                  <label style={{ display: 'block' }}>
                    <div className="lbl">SPOC</div>
                    <input key={`spoc-${lender.spoc ?? ''}`} defaultValue={lender.spoc ?? ''} placeholder="Who you actually call" onBlur={blurText('spoc')} style={{ width: '100%', marginTop: 4 }} />
                  </label>
                  <label style={{ display: 'block' }}>
                    <div className="lbl">Email</div>
                    <input key={`email-${lender.email ?? ''}`} type="email" defaultValue={lender.email ?? ''} placeholder="Where files and status checks go" onBlur={blurText('email')} style={{ width: '100%', marginTop: 4 }} />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default LenderDetail;
