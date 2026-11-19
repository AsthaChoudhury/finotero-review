import { useMemo, useState, type FC } from 'react';
import { IconCheck } from '../icons/icon';
import { showToast } from '../shared/Toast';
import type { ApiApplication, ApiDeal, ApiLender, ApiProduct } from '../../lib/queries';
import { numOrNull, useCreateLender, useLogFiles } from '../../lib/mutations';

const CLOSED = ['rejected', 'custrej', 'disbursed'];

interface Props {
  deal: ApiDeal;
  companyName: string;
  applications: ApiApplication[];
  lenders: ApiLender[];
  products: ApiProduct[];
  isAdmin: boolean;
  onClose: () => void;
}

export const LogFileModal: FC<Props> = ({ deal, companyName, applications, lenders: listed, products, isAdmin, onClose }) => {
  const [added, setAdded] = useState<ApiLender[]>([]);
  const lenders = useMemo(() => [...listed, ...added.filter((a) => !listed.some((l) => l.id === a.id))], [listed, added]);
  const activeProducts = products.filter((p) => p.isActive !== false);
  const [productId, setProductId] = useState(
    deal.productId && activeProducts.some((p) => p.id === deal.productId) ? deal.productId : activeProducts[0]?.id ?? '',
  );
  const [amount, setAmount] = useState('');
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const logFiles = useLogFiles();
  const createLender = useCreateLender();

  const liveFor = useMemo(() => new Set(
    applications.filter((a) => a.productId === productId && !CLOSED.includes(a.status) && a.lenderId).map((a) => a.lenderId!),
  ), [applications, productId]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return [...lenders].sort((a, b) => a.name.localeCompare(b.name)).filter((l) => l.name.toLowerCase().includes(q));
  }, [lenders, filter]);

  const typed = filter.trim();
  const typedIsNew = !!typed && !lenders.some((l) => l.name.toLowerCase() === typed.toLowerCase());
  const pickable = picked.filter((id) => !liveFor.has(id));

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const addTyped = () => createLender.mutate(typed, {
    onSuccess: (l) => { setAdded((a) => [...a, l]); setPicked((p) => [...p, l.id]); setFilter(''); showToast(`${l.name} added to your lender list`); },
  });

  const submit = () => {
    if (!productId) return showToast('Pick a product first');
    if (!pickable.length) return showToast('Pick at least one lender');
    const chosen = lenders.filter((l) => pickable.includes(l.id));
    logFiles.mutate({ dealId: deal.id, productId, lenders: chosen, loggedAmount: numOrNull(amount) ?? deal.amountRequested }, {
      onSuccess: ({ created, failed }) => {
        const ok = created ? `Logged ${companyName} with ${created} lender${created > 1 ? 's' : ''}` : '';
        if (failed.length) {
          const bad = `Couldn't log ${failed.map((f) => `${f.lender} (${f.error})`).join(', ')}`;
          showToast(ok ? `${ok}. ${bad}` : bad, 6000);
          setPicked(lenders.filter((l) => failed.some((f) => f.lender === l.name)).map((l) => l.id));
        } else {
          showToast(ok);
          onClose();
        }
      },
    });
  };

  const busy = logFiles.isPending || createLender.isPending;

  return (
    <>
      <div className="overlay" onClick={busy ? undefined : onClose} />
      <div className="modal" role="dialog" aria-label={`Log a file for ${companyName}`}>
        <div style={{ padding: '15px 18px 11px' }}>
          <div className="lbl">Log a file</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{companyName}</div>
        </div>
        <div style={{ padding: '0 18px 11px', display: 'flex', gap: 10 }}>
          <label style={{ flex: 1 }}>
            <div className="lbl">Product</div>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} style={{ width: '100%', marginTop: 4 }}>
              {!activeProducts.length && <option value="">No products set up</option>}
              {activeProducts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label style={{ flex: 1 }}>
            <div className="lbl">Amount each</div>
            <input
              type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder={deal.amountRequested != null ? String(deal.amountRequested) : ''}
              style={{ width: '100%', marginTop: 4 }}
            />
          </label>
        </div>
        <div style={{ padding: '0 18px 9px' }}>
          <input
            value={filter} onChange={(e) => setFilter(e.target.value)} autoFocus
            placeholder={isAdmin ? 'Type to filter, or type a new lender name' : 'Type to filter lenders'}
            style={{ width: '100%' }}
          />
        </div>
        <div style={{ maxHeight: 250, overflowY: 'auto', padding: '0 13px 9px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
          {shown.map((l) => {
            const logged = liveFor.has(l.id);
            const on = !logged && picked.includes(l.id);
            return (
              <button
                key={l.id} type="button" disabled={logged} onClick={() => toggle(l.id)}
                title={logged ? 'Already has a live file for this product' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, background: on ? '#A9741A14' : 'transparent', textAlign: 'left', cursor: logged ? 'default' : 'pointer' }}
              >
                <span style={{ width: 13, height: 13, borderRadius: 4, flex: '0 0 13px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1.5px solid ${on ? 'var(--gold)' : 'var(--line2)'}`, background: on ? 'var(--gold)' : 'transparent', color: 'var(--raise)' }}>
                  {on && <IconCheck />}
                </span>
                <span style={{ fontSize: 12, color: logged ? 'var(--dim)' : 'var(--text)' }}>{l.name}</span>
                {logged && <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dim)' }}>logged</span>}
              </button>
            );
          })}
          {!shown.length && (
            <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--dim)', padding: '6px 8px' }}>
              {lenders.length ? 'No lender matches.' : 'No lenders set up yet.'}
            </div>
          )}
        </div>
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--dim)' }}>
            {pickable.length ? `${pickable.length} selected · opens at Meeting Pending` : 'Pick one or more lenders'}
          </span>
          {isAdmin && typedIsNew && (
            <button className="btn gh" disabled={busy} onClick={addTyped} style={{ marginLeft: 'auto', fontSize: 12 }}>Add “{typed}”</button>
          )}
          <button className="btn gh" disabled={busy} onClick={onClose} style={isAdmin && typedIsNew ? undefined : { marginLeft: 'auto' }}>Cancel</button>
          <button className="btn pri" disabled={busy || !pickable.length || !productId} onClick={submit}>
            {logFiles.isPending ? 'Logging…' : 'Log'}
          </button>
        </div>
      </div>
    </>
  );
};
