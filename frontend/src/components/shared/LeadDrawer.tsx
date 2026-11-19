import { useState, type FC } from 'react';
import { LEAD_STAGES, lstg } from '../../types/lead';
import { leadDate, useLeadChangeRequests, type ApiLead, type ApiLeadChangeRequest } from '../../lib/queries';

export interface LeadDraft {
  name: string; phone: string; email: string; companyName: string; source: string;
  stage: string; nextDate: string; note: string;
}

export const draftFromLead = (l: ApiLead): LeadDraft => ({
  name: l.name ?? '', phone: l.phone ?? '', email: l.email ?? '', companyName: l.companyName ?? '',
  source: l.source ?? '', stage: l.stage, nextDate: leadDate(l.nextAt), note: l.note ?? '',
});

const LEAD_LABEL: Record<string, string> = {
  name: 'Name', phone: 'Phone', email: 'Email', companyName: 'Company', source: 'Source',
  stage: 'Stage', note: 'Comment', nextAt: 'Follow up', nextDate: 'Follow up',
};

export const AGENT_FIELDS: (keyof LeadDraft)[] = ['stage', 'nextDate', 'note'];

const showChange = (k: string, v: string | null) =>
  !v ? '—' : k === 'stage' ? lstg(v)[1] : k === 'nextAt' ? leadDate(v) : v.slice(0, 60);

interface LeadDrawerProps {
  lead: ApiLead;
  isAdmin: boolean;
  canWork: boolean;
  userName: (id: string | null) => string;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: LeadDraft, reason: string) => void;
  onDecide: (req: ApiLeadChangeRequest, approve: boolean) => void;
  onConvert?: () => void;
  onDelete?: () => void;
  converting: boolean;
  onOpenCustomer?: () => void;
}

export const LeadDrawer: FC<LeadDrawerProps> = ({
  lead, isAdmin, canWork, userName, saving, onClose, onSave, onDecide, onConvert, onDelete, converting, onOpenCustomer,
}) => {
  const [draft, setDraft] = useState<LeadDraft>(() => draftFromLead(lead));
  const [reason, setReason] = useState('');
  const historyQ = useLeadChangeRequests(lead.id);
  const history = (historyQ.data ?? []).slice(0, 8);
  const pending = (historyQ.data ?? []).filter((r) => r.status === 'pending');

  const pendOn = (k: string) => pending.find((r) => r.changes[k === 'nextDate' ? 'nextAt' : k]);
  const set = (k: keyof LeadDraft, v: string) => setDraft((prev) => ({ ...prev, [k]: v }));
  const editable = (k: keyof LeadDraft) => isAdmin || (canWork && AGENT_FIELDS.includes(k));

  const field = (k: keyof LeadDraft, type?: string) => {
    const pr = pendOn(k);
    return (
      <label style={{ fontSize: 11, color: 'var(--mut)', display: 'block', marginBottom: 9 }}>
        {LEAD_LABEL[k] || k}
        {pr && <span style={{ color: 'var(--amb)' }}> · {showChange(k, pr.changes[k]?.to ?? null)} awaiting approval</span>}
        <input
          value={draft[k]} type={type} disabled={!editable(k)}
          onChange={(e) => set(k, e.target.value)}
          style={{ width: '100%', marginTop: 3, fontSize: 12 }}
        />
      </label>
    );
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div style={{ padding: '18px 20px 6px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: 17 }}>{lead.name || 'Lead'}</h3>
            <div style={{ fontSize: 11, color: 'var(--dim)' }}>
              {lead.companyName || ''}
              {lead.assignedToId ? `${lead.companyName ? ' · ' : ''}${userName(lead.assignedToId)}` : `${lead.companyName ? ' · ' : ''}unassigned`}
            </div>
          </div>
          <button className="btn gh" onClick={onClose}>Close</button>
        </div>

        <div style={{ padding: '0 20px 20px' }}>
          {pending.length > 0 && (
            <div style={{ border: '1px solid var(--amb)', borderRadius: 8, padding: '9px 11px', marginBottom: 12, fontSize: 12, color: 'var(--mut)' }}>
              {pending.length} change{pending.length === 1 ? '' : 's'} awaiting approval on this lead
              {isAdmin && <> — <button className="lnk" onClick={() => pending.forEach((r) => onDecide(r, true))}>approve them</button> or <button className="lnk" onClick={() => pending.forEach((r) => onDecide(r, false))}>reject</button></>}
            </div>
          )}
          <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 10 }}>
            {isAdmin ? 'You are an admin — your edits apply immediately.'
              : canWork ? 'You can propose a new stage, follow-up date or comment; an admin approves it.'
              : 'This lead is not assigned to you.'}
          </div>

          {field('name')}{field('phone')}{field('email', 'email')}
          {field('companyName')}{field('source')}

          <label style={{ fontSize: 11, color: 'var(--mut)', display: 'block', marginBottom: 9 }}>
            {LEAD_LABEL.stage}
            {pendOn('stage') && <span style={{ color: 'var(--amb)' }}> · {showChange('stage', pendOn('stage')!.changes.stage.to)} awaiting approval</span>}
            <select disabled={!editable('stage')} value={draft.stage} onChange={(e) => set('stage', e.target.value)} style={{ width: '100%', marginTop: 3, fontSize: 12 }}>
              {LEAD_STAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>

          <label style={{ fontSize: 11, color: 'var(--mut)', display: 'block', marginBottom: 9 }}>
            {LEAD_LABEL.nextAt}
            {pendOn('nextDate') && <span style={{ color: 'var(--amb)' }}> · {showChange('nextAt', pendOn('nextDate')!.changes.nextAt.to)} awaiting approval</span>}
            <input type="date" disabled={!editable('nextDate')} value={draft.nextDate} onChange={(e) => set('nextDate', e.target.value)} style={{ width: '100%', marginTop: 3, fontSize: 12 }} />
          </label>

          <label style={{ fontSize: 11, color: 'var(--mut)', display: 'block', marginBottom: 9 }}>
            {LEAD_LABEL.note}
            {pendOn('note') && <span style={{ color: 'var(--amb)' }}> · change awaiting approval</span>}
            <textarea disabled={!editable('note')} value={draft.note} onChange={(e) => set('note', e.target.value)} style={{ width: '100%', height: 70, marginTop: 3, fontSize: 12 }} />
          </label>

          {canWork && !isAdmin && (
            <label style={{ fontSize: 11, color: 'var(--mut)', display: 'block', marginBottom: 9 }}>
              Why (optional)
              <input placeholder="e.g. number confirmed on call" value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', marginTop: 3, fontSize: 12 }} />
            </label>
          )}

          {canWork && (
            <button className="btn pri" disabled={saving} onClick={() => onSave(draft, reason)}>
              {saving ? 'Saving…' : isAdmin ? 'Save changes' : 'Send for approval'}
            </button>
          )}

          {history.length > 0 && (
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 14, paddingTop: 12 }}>
              <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 6 }}>Change history</div>
              {history.map((r) => (
                <div key={r.id} style={{ fontSize: 11, color: 'var(--mut)', marginBottom: 4 }}>
                  {userName(r.requestedById)} · {Object.keys(r.changes).map((k) => LEAD_LABEL[k] || k).join(', ')} ·{' '}
                  {r.status === 'pending' ? <span style={{ color: 'var(--amb)' }}>pending</span>
                    : r.status === 'approved' ? <span style={{ color: 'var(--grn)' }}>approved</span>
                    : <span style={{ color: 'var(--red)' }}>rejected</span>}
                </div>
              ))}
            </div>
          )}

          {!lead.convertedDealId && onConvert && (
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
              <button className="btn" disabled={converting} onClick={onConvert}>{converting ? 'Converting…' : 'Convert to customer'}</button>
              <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 6 }}>The lead stays here and links to the new customer.</div>
            </div>
          )}
          {lead.convertedDealId && (
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12, fontSize: 12 }}>
              Converted{onOpenCustomer ? <> — <button className="lnk" onClick={onOpenCustomer}>open the customer</button></> : ''}
            </div>
          )}
          {onDelete && (
            <div style={{ marginTop: 16 }}>
              <button className="lnk" style={{ fontSize: 11, color: 'var(--red)' }} onClick={onDelete}>Delete this lead</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
