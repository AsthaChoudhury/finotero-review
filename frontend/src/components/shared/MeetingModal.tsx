import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { showToast } from './Toast';
import { meetingAtIso, toMeeting } from '../../lib/book';
import { useCompanies, useDeals, useLenders, useMeetings, type ApiMeeting } from '../../lib/queries';
import { useCreateMeeting, useDeleteMeeting, useUpdateMeeting } from '../../lib/mutations';
import { useAuth } from '../../context/AuthContext';
import type { MeetingTarget } from '../../lib/meetingBus';

const KINDS: { id: ApiMeeting['kind']; label: string }[] = [
  { id: 'meeting', label: 'Meeting' }, { id: 'call', label: 'Call' }, { id: 'visit', label: 'Visit' }, { id: 'task', label: 'To-do' },
];
const kindLabel = (k: ApiMeeting['kind']) => KINDS.find((x) => x.id === k)?.label ?? 'Meeting';

const pad = (n: number) => String(n).padStart(2, '0');
const tomorrow = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const MeetingModal: FC<{ target: MeetingTarget; onClose: () => void }> = ({ target, onClose }) => {
  const meetingsQ = useMeetings();
  if (!('id' in target)) return <MeetingForm target={target} onClose={onClose} />;
  if (!meetingsQ.data) return null;
  const existing = meetingsQ.data.find((m) => m.id === target.id);
  if (!existing) {
    return (
      <>
        <div className="overlay" onClick={onClose} />
        <div className="modal" role="dialog" style={{ maxWidth: 420, padding: 18 }}>
          <div style={{ fontSize: 13, marginBottom: 12 }}>This meeting was removed.</div>
          <button className="btn" onClick={onClose}>OK</button>
        </div>
      </>
    );
  }
  return <MeetingForm existing={existing} target={target} onClose={onClose} />;
};

const MeetingForm: FC<{ existing?: ApiMeeting; target: MeetingTarget; onClose: () => void }> = ({ existing, target, onClose }) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const lendersQ = useLenders();
  const create = useCreateMeeting();
  const update = useUpdateMeeting();
  const remove = useDeleteMeeting();

  const start = existing ? toMeeting(existing) : undefined;
  const canEdit = !existing || isAdmin || existing.createdById === currentUser?.id;

  const deals = (dealsQ.data ?? [])
    .filter((d) => isAdmin || d.assignedToId === currentUser?.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const companies = (companiesQ.data ?? [])
    .filter((c) => deals.some((d) => d.companyId === c.id) || c.id === existing?.companyId)
    .sort((a, b) => a.name.localeCompare(b.name));

  const fresh = 'id' in target ? {} : target;
  const [kind, setKind] = useState<ApiMeeting['kind']>(existing?.kind ?? fresh.kind ?? 'meeting');
  const [companyId, setCompanyId] = useState(existing?.companyId ?? ('companyId' in target ? target.companyId ?? '' : ''));
  const [lenderId, setLenderId] = useState(existing?.lenderId ?? ('lenderId' in target ? target.lenderId ?? '' : ''));
  const [date, setDate] = useState(start?.date ?? fresh.date ?? tomorrow());
  const [time, setTime] = useState(start?.time ?? (fresh.time || '10:00'));
  const [note, setNote] = useState(existing?.note ?? '');
  const [link, setLink] = useState(existing?.link ?? '');
  const autoTitle = (k: ApiMeeting['kind'], cid: string, lid: string) => {
    const who = companiesQ.data?.find((c) => c.id === cid)?.name ?? lendersQ.data?.find((l) => l.id === lid)?.name;
    return who ? `${kindLabel(k)} — ${who}` : '';
  };
  const [title, setTitle] = useState(existing?.title ?? autoTitle(kind, companyId, lenderId));
  const [titleTouched, setTitleTouched] = useState(!!existing);
  const retitle = (k: ApiMeeting['kind'], cid: string, lid: string) => { if (!titleTouched) setTitle(autoTitle(k, cid, lid)); };

  const busy = create.isPending || update.isPending || remove.isPending;
  const save = () => {
    if (!title.trim()) return showToast('Give it a title');
    if (!date) return showToast('Pick a date');
    const dealId = !companyId ? null
      : companyId === existing?.companyId ? existing.dealId
        : deals.find((d) => d.companyId === companyId)?.id ?? null;
    const m = {
      title: title.trim(), kind, meetingAt: meetingAtIso(date, time), note: note.trim() || null, link: link.trim() || null,
      dealId, lenderId: lenderId || null,
    };
    const done = { onSuccess: () => { showToast(existing ? 'Meeting updated' : 'Scheduled'); onClose(); } };
    if (existing) update.mutate({ id: existing.id, m }, done);
    else create.mutate(m, done);
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-label={existing ? 'Edit meeting' : 'Schedule'} style={{ maxWidth: 520 }}>
        <div style={{ padding: '15px 18px 9px' }}>
          <div className="lbl">{existing ? 'Edit' : 'Schedule'}</div>
          {!canEdit && <div style={{ fontSize: 11, color: 'var(--amber)', marginTop: 4 }}>Only whoever scheduled this, or an admin, can change it.</div>}
        </div>
        <fieldset disabled={!canEdit} style={{ border: 'none', margin: 0, padding: '0 18px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div className="tabs" style={{ alignSelf: 'flex-start' }}>
            {KINDS.map((k) => (
              <button key={k.id} className={`tab${kind === k.id ? ' on' : ''}`} onClick={() => { setKind(k.id); retitle(k.id, companyId, lenderId); }}>{k.label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 200px' }}><div className="lbl">Customer</div>
              <select value={companyId} onChange={(e) => { setCompanyId(e.target.value); retitle(kind, e.target.value, lenderId); }} style={{ width: '100%', marginTop: 4 }}>
                <option value="">— none —</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label style={{ flex: '1 1 160px' }}><div className="lbl">Lender</div>
              <select value={lenderId} onChange={(e) => { setLenderId(e.target.value); retitle(kind, companyId, e.target.value); }} style={{ width: '100%', marginTop: 4 }}>
                <option value="">— none —</option>
                {(lendersQ.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          </div>
          <label><div className="lbl">Title</div>
            <input value={title} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); }} style={{ width: '100%', marginTop: 4 }} />
          </label>
          <div style={{ display: 'flex', gap: 9 }}>
            <label style={{ flex: 1 }}><div className="lbl">Date</div>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: '100%', marginTop: 4 }} />
            </label>
            <label style={{ flex: 1 }}><div className="lbl">Time</div>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ width: '100%', marginTop: 4 }} />
            </label>
          </div>
          <label><div className="lbl">Notes</div>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} style={{ width: '100%', marginTop: 4, resize: 'vertical' }} placeholder="Agenda, who's attending, what to bring…" />
          </label>
          <label><div className="lbl">Link</div>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Meet / Zoom link or address" style={{ width: '100%', marginTop: 4 }} />
          </label>
        </fieldset>
        <div style={{ padding: '11px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {existing && canEdit && (
            <button
              className="btn gh" style={{ color: 'var(--red)' }} disabled={busy}
              onClick={() => { if (window.confirm('Remove this from the schedule?')) remove.mutate(existing.id, { onSuccess: onClose }); }}
            >
              Delete
            </button>
          )}
          {existing?.companyId && (
            <button className="btn gh" onClick={() => { onClose(); navigate(`/customers/${existing.companyId}`); }}>Open customer</button>
          )}
          <button className="btn gh" style={{ marginLeft: 'auto' }} onClick={onClose}>{canEdit ? 'Cancel' : 'Close'}</button>
          {canEdit && <button className="btn pri" disabled={busy} onClick={save}>{existing ? 'Save' : 'Schedule'}</button>}
        </div>
      </div>
    </>
  );
};
