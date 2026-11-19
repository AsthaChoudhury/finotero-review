import { useState, type FC, type InputHTMLAttributes, type ReactNode } from 'react';
import { LEAD_STAGES } from '../../types/lead';
import { showToast } from './Toast';
import { toNextAt, type ApiLead, type ApiProduct, type ApiUser } from '../../lib/queries';
import { strOrNull, useCreateLead } from '../../lib/mutations';

interface Props {
  isAdmin: boolean;
  currentUserId: string;
  agents: ApiUser[];
  products: ApiProduct[];
  onClose: () => void;
  onCreated: (lead: ApiLead) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const NewLeadModal: FC<Props> = ({ isAdmin, currentUserId, agents, products, onClose, onCreated }) => {
  const [f, setF] = useState({
    name: '', companyName: '', phone: '', email: '', source: '', productId: '',
    stage: 'new', nextDate: '', note: '', assignedToId: '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const createLead = useCreateLead();

  const submit = () => {
    if (!f.name.trim()) return showToast('A lead needs a name');
    if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) return showToast('That email doesn’t look right');
    createLead.mutate({
      name: f.name.trim(), companyName: strOrNull(f.companyName), phone: strOrNull(f.phone), email: strOrNull(f.email),
      source: strOrNull(f.source), productId: f.productId || null, stage: f.stage,
      assignedToId: isAdmin ? (f.assignedToId || null) : currentUserId,
      note: strOrNull(f.note), nextAt: toNextAt(f.nextDate),
    }, {
      onSuccess: (lead) => { showToast(`${lead.name} added to leads`); onCreated(lead); },
    });
  };

  const row = { display: 'flex', gap: 10, padding: '0 18px 10px' } as const;
  const cell = (label: string, el: ReactNode) => (
    <label style={{ flex: 1, minWidth: 0 }}><div className="lbl">{label}</div><div style={{ marginTop: 4 }}>{el}</div></label>
  );
  const input = (k: keyof typeof f, props: InputHTMLAttributes<HTMLInputElement> = {}) =>
    <input value={f[k]} onChange={set(k)} style={{ width: '100%' }} {...props} />;

  return (
    <>
      <div className="overlay" onClick={createLead.isPending ? undefined : onClose} />
      <form
        className="modal" role="dialog" aria-label="New lead"
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        <div style={{ padding: '15px 18px 11px' }}>
          <div className="lbl">New lead</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>Someone worth a call</div>
        </div>
        <div style={row}>
          {cell('Name *', input('name', { autoFocus: true, required: true }))}
          {cell('Company', input('companyName'))}
        </div>
        <div style={row}>
          {cell('Phone', input('phone', { type: 'tel' }))}
          {cell('Email', input('email', { type: 'email' }))}
        </div>
        <div style={row}>
          {cell('Source', input('source', { placeholder: 'e.g. referral, IndiaMART' }))}
          {cell('Product', (
            <select value={f.productId} onChange={set('productId')} style={{ width: '100%' }}>
              <option value="">Not sure yet</option>
              {products.filter((p) => p.isActive !== false).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ))}
        </div>
        <div style={row}>
          {cell('Stage', (
            <select value={f.stage} onChange={set('stage')} style={{ width: '100%' }}>
              {LEAD_STAGES.filter(([id]) => id !== 'converted').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          ))}
          {cell('Follow up', input('nextDate', { type: 'date' }))}
        </div>
        {isAdmin && (
          <div style={row}>
            {cell('Assign to', (
              <select value={f.assignedToId} onChange={set('assignedToId')} style={{ width: '100%' }}>
                <option value="">Unassigned</option>
                <option value={currentUserId}>Me</option>
                {agents.filter((a) => a.id !== currentUserId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            ))}
          </div>
        )}
        <div style={{ padding: '0 18px 12px' }}>
          {cell('Comment', <textarea value={f.note} onChange={set('note')} rows={2} style={{ width: '100%', resize: 'vertical' }} />)}
        </div>
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
          {!isAdmin && <span style={{ fontSize: 12, color: 'var(--dim)' }}>It’ll be assigned to you</span>}
          <button type="button" className="btn gh" disabled={createLead.isPending} onClick={onClose} style={{ marginLeft: 'auto' }}>Cancel</button>
          <button type="submit" className="btn pri" disabled={createLead.isPending || !f.name.trim()}>
            {createLead.isPending ? 'Adding…' : 'Add lead'}
          </button>
        </div>
      </form>
    </>
  );
};
