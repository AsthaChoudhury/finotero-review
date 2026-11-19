import { useMemo, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtA } from '../types/pipeline';
import { LAGR_ST } from '../types/lender';
import { StatusSelect } from '../components/shared/StatusSelect';
import { CommonActions } from '../components/shared/CommonActions';
import { DocButton } from '../components/customers/Docbutton';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import {
  disbursedByApp, disbursedOf, lenderDocProgress, useAllLenderDocuments, useApplications, useChecklistItems,
  useDisbursements, useLenders,
  type ApiLender, type ApiLenderDocument,
} from '../lib/queries';
import { useUpdateLender } from '../lib/mutations';

interface LenderRow {
  lender: ApiLender;
  n: number; logged: number; sanc: number; disb: number;
  avgTat: number | null; won: number; lost: number;
}

const DAY = 86400000;

export const Lenders: FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';

  const lendersQ = useLenders();
  const appsQ = useApplications();
  const checklistQ = useChecklistItems();
  const docsQ = useAllLenderDocuments();
  const disbQ = useDisbursements();
  const updateLender = useUpdateLender();

  const rows = useMemo<LenderRow[]>(() => {
    const disbByApp = disbursedByApp(disbQ.data);
    const byId = new Map<string, LenderRow>();
    (lendersQ.data ?? []).forEach((lender) => byId.set(lender.id, {
      lender, n: 0, logged: 0, sanc: 0, disb: 0, avgTat: null, won: 0, lost: 0,
    }));
    const tats = new Map<string, number[]>();
    (appsQ.data ?? []).forEach((a) => {
      const o = a.lenderId ? byId.get(a.lenderId) : undefined;
      if (!o) return;
      o.n++;
      o.logged += Number(a.loggedAmount) || 0;
      o.sanc += Number(a.sanctionedAmount) || 0;
      o.disb += disbursedOf(a, disbByApp);
      if (a.status === 'disbursed') o.won++;
      if (a.status === 'rejected' || a.status === 'custrej') o.lost++;
      if (a.loginDate && a.outcomeDate) {
        const t = Math.round((new Date(a.outcomeDate).getTime() - new Date(a.loginDate).getTime()) / DAY);
        if (t >= 0) tats.set(o.lender.id, [...(tats.get(o.lender.id) ?? []), t]);
      }
    });
    tats.forEach((ts, id) => { byId.get(id)!.avgTat = Math.round(ts.reduce((x, y) => x + y, 0) / ts.length); });
    return [...byId.values()].sort((a, b) => b.logged - a.logged || a.lender.name.localeCompare(b.lender.name));
  }, [lendersQ.data, appsQ.data, disbQ.data]);

  const docsByLender = useMemo(() => {
    const m = new Map<string, ApiLenderDocument[]>();
    (docsQ.data ?? []).forEach((d) => { const l = m.get(d.lenderId) ?? []; l.push(d); m.set(d.lenderId, l); });
    return m;
  }, [docsQ.data]);

  const header = (
    <div className="top">
      <div>
        <h1>Lenders</h1>
        <div className="subT">Every empanelled lender, and how they perform</div>
      </div>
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
        {header}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load lenders: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header}<div className="body"><div className="empty">Loading lenders…</div></div></>;
  }

  return (
    <>
      {header}
      <div className="body">
        {rows.length ? (
          <div className="tw" style={{ maxHeight: 'none' }}>
            <table className="lendT" style={{ minWidth: 940 }}>
              <thead>
                <tr>
                  <th className="nm">Lender</th>
                  <th>Agreement</th>
                  <th>Docs</th>
                  <th style={{ textAlign: 'right' }}>Files</th>
                  <th style={{ textAlign: 'right' }}>Logged</th>
                  <th style={{ textAlign: 'right' }}>Sanctioned</th>
                  <th style={{ textAlign: 'right' }}>Disbursed</th>
                  <th style={{ textAlign: 'right' }}>Avg TAT</th>
                  <th>Sanctioned vs rejected</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const rec = l.lender;
                  const open = () => navigate(`/lenders/${encodeURIComponent(rec.name)}`);
                  const docs = lenderDocProgress(checklistQ.data ?? [], docsByLender.get(rec.id) ?? []);
                  const total = Math.max(l.won + l.lost, 1);
                  return (
                    <tr key={rec.id}>
                      <td className="nm" style={{ fontWeight: 600 }}>
                        <button className="lname" style={{ fontWeight: 600, textAlign: 'left' }} title={rec.spoc ? `${rec.name} · ${rec.spoc}` : rec.name} onClick={open}>
                          {rec.name}
                        </button>
                      </td>
                      <td>
                        {isAdmin
                          ? <StatusSelect status={rec.agrStatus || 'pending'} list={LAGR_ST} compact onChange={(v) => updateLender.mutate({ lender: rec, changes: { agrStatus: v } })} />
                          : <span style={{ fontSize: 12, color: (LAGR_ST.find((s) => s.id === (rec.agrStatus || 'pending')) || LAGR_ST[0]).c }}>{(LAGR_ST.find((s) => s.id === (rec.agrStatus || 'pending')) || LAGR_ST[0]).s}</span>}
                      </td>
                      <td>
                        {docs.need.length
                          ? <DocButton need={docs.need.length} inHand={docs.inHand.length} queryCount={docs.query.length} hasOutstanding={docs.pending.length + docs.query.length > 0} onClick={open} />
                          : '—'}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>{l.n}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(l.logged)}</td>
                      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(l.sanc)}</td>
                      <td className="mono" style={{ textAlign: 'right', color: l.disb ? 'var(--gold)' : 'inherit' }}>{fmtA(l.disb)}</td>
                      <td className="mono" style={{ textAlign: 'right', color: l.avgTat != null && l.avgTat > 30 ? 'var(--red)' : 'var(--mut)' }}>
                        {l.avgTat != null ? `${l.avgTat}d` : '—'}
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ display: 'flex', width: 88, height: 4, borderRadius: 2, overflow: 'hidden', background: 'var(--raise)' }}>
                            <i style={{ width: `${(l.won / total) * 100}%`, background: 'var(--gold)' }} />
                            <i style={{ width: `${(l.lost / total) * 100}%`, background: 'var(--red)', opacity: 0.7 }} />
                          </span>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--mut)' }}>{l.won}W · {l.lost}L</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No lenders yet.</div>
        )}
      </div>
    </>
  );
};

export default Lenders;
