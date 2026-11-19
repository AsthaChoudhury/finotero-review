import { useState, type FC, type FormEvent, type ReactNode } from 'react';
import { showToast } from '../shared/Toast';
import type { ApiDeal, ApiLender, ApiProduct, ApiUser } from '../../lib/queries';
import { numOrNull, strOrNull, useCreateDeal } from '../../lib/mutations';

interface Props {
  companyId: string;
  companyName: string;
  products: ApiProduct[];
  lenders: ApiLender[];
  agents: ApiUser[] | undefined;
  isAdmin: boolean;
  defaultProductId: string | null;
  onClose: () => void;
  onCreated: (deal: ApiDeal) => void;
}

export const NewDealModal: FC<Props> = ({
  companyId, companyName, products, lenders, agents, isAdmin, defaultProductId, onClose, onCreated,
}) => {
  const active = products.filter((p) => p.isActive !== false);
  const [productId, setProductId] = useState(defaultProductId && active.some((p) => p.id === defaultProductId) ? defaultProductId : '');
  const [amount, setAmount] = useState('');
  const [existingLenderId, setExistingLenderId] = useState('');
  const [referrer, setReferrer] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const create = useCreateDeal();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!productId) return showToast('Pick the product for this deal');
    create.mutate({
      companyId, productId, amountRequested: numOrNull(amount), referrer: strOrNull(referrer),
      existingLenderId: existingLenderId || null, assignedToId: isAdmin ? assignedToId || null : null,
    }, {
      onSuccess: (deal) => { showToast(`New ${active.find((p) => p.id === productId)?.name ?? ''} deal for ${companyName}`); onCreated(deal); },
    });
  };

  const field = (label: string, el: ReactNode) => (
    <label style={{ flex: 1, minWidth: 0 }}><div className="lbl">{label}</div><div style={{ marginTop: 4 }}>{el}</div></label>
  );
  const row = { display: 'flex', gap: 10, padding: '0 18px 11px' } as const;

  return (
    <>
      <div className="overlay" onClick={create.isPending ? undefined : onClose} />
      <form className="modal" role="dialog" aria-label={`New deal for ${companyName}`} onSubmit={submit}>
        <div style={{ padding: '15px 18px 11px' }}>
          <div className="lbl">New deal</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{companyName}</div>
        </div>
        <div style={row}>
          {field('Product *', (
            <select value={productId} onChange={(e) => setProductId(e.target.value)} style={{ width: '100%' }} autoFocus required>
              <option value="" disabled>Pick a product</option>
              {active.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ))}
          {field('Amount requested', <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: '100%' }} />)}
        </div>
        <div style={row}>
          {field('Current lender', (
            <select value={existingLenderId} onChange={(e) => setExistingLenderId(e.target.value)} style={{ width: '100%' }}>
              <option value="">None / not known</option>
              {[...lenders].sort((a, b) => a.name.localeCompare(b.name)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          ))}
          {field('Referred by', <input value={referrer} onChange={(e) => setReferrer(e.target.value)} style={{ width: '100%' }} />)}
        </div>
        {isAdmin && (
          <div style={row}>
            {field('Assign to', (
              <select value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)} style={{ width: '100%' }}>
                <option value="">Unassigned — agents can claim it</option>
                {(agents ?? []).filter((u) => u.role === 'AGENT' && u.isActive !== false)
                  .map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            ))}
          </div>
        )}
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
          {!isAdmin && <span style={{ fontSize: 12, color: 'var(--dim)' }}>It’ll be assigned to you</span>}
          <button type="button" className="btn gh" style={{ marginLeft: 'auto' }} disabled={create.isPending} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn pri" disabled={create.isPending || !productId}>{create.isPending ? 'Adding…' : 'Add deal'}</button>
        </div>
      </form>
    </>
  );
};
