import { useMemo, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtA, REN_ST } from '../types/pipeline';
import { EditableCell } from '../components/customers/Editablecell';
import { CommonActions } from '../components/shared/CommonActions';
import { errorMessage } from '../lib/api';
import { useDeals, useLenders, type ApiDeal } from '../lib/queries';
import { strOrNull, useUpdateDeal } from '../lib/mutations';

const daysUntil = (iso: string) => Math.round((new Date(iso).getTime() - Date.now()) / 86400000);

export const Renewals: FC = () => {
  const navigate = useNavigate();
  const dealsQ = useDeals();
  const lendersQ = useLenders();
  const updateDeal = useUpdateDeal();

  const rows = useMemo(
    () => (dealsQ.data ?? [])
      .filter((d) => d.renewalDate)
      .map((d) => ({ d, days: daysUntil(d.renewalDate!) }))
      .sort((a, b) => a.days - b.days),
    [dealsQ.data],
  );

  const patch = (deal: ApiDeal, changes: Partial<ApiDeal>) => updateDeal.mutate({ deal, changes });

  const failed = [dealsQ, lendersQ].find((q) => q.isError);
  const loading = [dealsQ, lendersQ].some((q) => q.isPending);

  return (
    <>
      <div className="top">
        <div><h1>Renewals</h1><div className="subT">Every deal with a renewal date, soonest first</div></div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          <CommonActions />
        </div>
      </div>
      <div className="body">
        {failed ? (
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load renewals: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => failed.refetch()}>Retry</button>
          </div>
        ) : loading ? (
          <div className="empty">Loading renewals…</div>
        ) : rows.length ? (
          <div className="tw" style={{ maxHeight: 'none' }}>
            <table style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th className="nm">Customer</th>
                  <th>FI</th>
                  <th>Renewal date</th>
                  <th>Days</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Requirement</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ d, days }) => {
                  const existingLenderName = lendersQ.data?.find((l) => l.id === d.existingLenderId)?.name ?? '';
                  return (
                    <tr key={d.id}>
                      <td className="nm">
                        <button style={{ fontWeight: 600 }} className="lnk" onClick={() => navigate(`/customers/${d.companyId}`)}>{d.companyName}</button>
                      </td>
                      <td>
                        {existingLenderName
                          ? <button className="heroLink" style={{ color: 'var(--mut)', fontSize: 12 }} onClick={() => navigate(`/lenders/${encodeURIComponent(existingLenderName)}`)}>{existingLenderName}</button>
                          : <span style={{ color: 'var(--dim)', fontSize: 12 }}>none on file</span>}
                      </td>
                      <td><EditableCell value={d.renewalDate} type="date" onCommit={(v) => patch(d, { renewalDate: strOrNull(v) })} /></td>
                      <td className="mono" style={{ color: days < 0 ? 'var(--red)' : days <= 30 ? 'var(--gold)' : days <= 90 ? '#9C8420' : 'var(--dim)' }}>
                        {days < 0 ? `${-days}d overdue` : `${days}d`}
                      </td>
                      <td>
                        <select value={d.renewalStatus ?? ''} onChange={(e) => patch(d, { renewalStatus: e.target.value || null })} style={{ fontSize: 12 }}>
                          <option value="">—</option>
                          {REN_ST.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(d.amountRequested)}</td>
                      <td><EditableCell value={d.remarks} muted width={180} onCommit={(v) => patch(d, { remarks: strOrNull(v) })} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="panel"><div className="empty">No renewal dates set yet.</div></div>
        )}
      </div>
    </>
  );
};

export default Renewals;
