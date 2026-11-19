import { useState, type FC } from 'react';
import { fmtA, fmtD } from '../../types/pipeline';
import { IconPlus, IconX } from '../icons/icon';
import { showToast } from './Toast';
import type { ApiApplication, ApiDisbursement } from '../../lib/queries';
import { numOrNull, useAddDisbursement, useDeleteDisbursement } from '../../lib/mutations';

const DISBURSABLE = ['sanction', 'ts', 'disbpend', 'disbursed'];
const today = () => new Date().toISOString().slice(0, 10);

interface Props {
  app: Pick<ApiApplication, 'id' | 'status' | 'sanctionedAmount'>;
  tranches: ApiDisbursement[];
  compact?: boolean;
  emptyText?: string;
}

export const Tranches: FC<Props> = ({ app, tranches, compact, emptyText = 'Nothing released yet on this file.' }) => {
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const add = useAddDisbursement();
  const del = useDeleteDisbursement();

  const rows = [...tranches].sort((x, y) => x.disbursedOn.localeCompare(y.disbursedOn));
  const total = rows.reduce((s, d) => s + Number(d.amount), 0);
  const canAdd = DISBURSABLE.includes(app.status);

  const save = () => {
    const amt = numOrNull(amount);
    if (!amt || amt <= 0) return showToast('Enter the amount released');
    add.mutate({ applicationId: app.id, disbursedOn: date, amount: amt, reference: ref.trim() || null }, {
      onSuccess: () => { setAdding(false); setAmount(''); setRef(''); setDate(today()); showToast(`${fmtA(amt)} recorded`); },
    });
  };

  return (
    <div style={{ fontSize: 12 }}>
      {rows.length ? rows.map((d) => (
        <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: compact ? '2px 0' : '5px 0', borderTop: compact ? undefined : '1px solid var(--line)' }}>
          <span style={{ width: 70, color: 'var(--mut)' }}>{fmtD(d.disbursedOn)}</span>
          <span className="mono" style={{ color: 'var(--gold)', minWidth: 80 }}>{fmtA(d.amount)}</span>
          <span style={{ flex: 1, color: 'var(--dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.reference || ''}</span>
          <button className="lnk" title="Remove this tranche" aria-label="Remove this tranche" disabled={del.isPending} onClick={() => del.mutate(d.id)}><IconX /></button>
        </div>
      )) : emptyText && <div style={{ color: 'var(--dim)' }}>{emptyText}</div>}

      {rows.length > 1 && <div className="mono" style={{ marginTop: 4, color: 'var(--mut)' }}>Total {fmtA(total)}</div>}

      {adding ? (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} style={{ fontSize: 12 }} />
          <input
            type="number" min={0} autoFocus value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder={app.sanctionedAmount ? String(Math.max(0, app.sanctionedAmount - total)) : 'Amount'}
            style={{ width: 120, fontSize: 12 }}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / reference" style={{ width: 150, fontSize: 12 }} />
          <button className="btn pri" style={{ fontSize: 11 }} disabled={add.isPending} onClick={save}>Save</button>
          <button className="btn gh" style={{ fontSize: 11 }} onClick={() => setAdding(false)}>Cancel</button>
        </div>
      ) : (
        <button
          className="btn gh" style={{ fontSize: 11, marginTop: 6 }} disabled={!canAdd} onClick={() => setAdding(true)}
          title={canAdd ? undefined : 'Money can only be recorded once the file is sanctioned'}
        >
          <IconPlus />Add tranche
        </button>
      )}
    </div>
  );
};
