import { useMemo, useState, type FC } from 'react';
import { REM_WIN, REM_KINDS } from '../types/reminder';
import { IconWhatsapp, IconClock } from '../components/icons/icon';
import { CommonActions } from '../components/shared/CommonActions';
import { CustomerComposer } from '../components/shared/Composers';
import { showToast } from '../components/shared/Toast';
import { errorMessage } from '../lib/api';
import { toMeeting } from '../lib/book';
import { openMeeting } from '../lib/meetingBus';
import { addDays, buildReminders, type ReminderRow } from '../lib/reminders';
import {
  useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals, useLenders, useMeetings, useSettings,
} from '../lib/queries';
import { useUpdateApplication } from '../lib/mutations';

const MOVABLE = ['followup', 'quiet'];

type MsgKind = 'status' | 'docs' | 'nudge';
const msgKindFor = (k: string): MsgKind => (k === 'status' ? 'status' : k === 'docs' ? 'docs' : 'nudge');
interface QueueItem { companyId: string; dealId?: string; kind: MsgKind }

export const Reminders: FC = () => {
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const lendersQ = useLenders();
  const meetingsQ = useMeetings();
  const checklistQ = useChecklistItems();
  const docsQ = useAllCompanyDocuments();
  const settingsQ = useSettings();
  const updateApp = useUpdateApplication();
  const queries = [companiesQ, dealsQ, appsQ, lendersQ, meetingsQ, checklistQ, docsQ];

  const all = useMemo<ReminderRow[]>(() => {
    const [companies, deals, applications, lenders, meetings, checklist, companyDocs] =
      [companiesQ.data, dealsQ.data, appsQ.data, lendersQ.data, meetingsQ.data, checklistQ.data, docsQ.data];
    if (!companies || !deals || !applications || !lenders || !meetings || !checklist || !companyDocs) return [];
    return buildReminders({ companies, deals, applications, lenders, meetings: meetings.map(toMeeting), checklist, companyDocs });
  }, [companiesQ.data, dealsQ.data, appsQ.data, lendersQ.data, meetingsQ.data, checklistQ.data, docsQ.data]);

  const [winPicked, setWin] = useState<string | null>(null);
  const win = winPicked ?? settingsQ.data?.remDefaultWin ?? 'now';
  const [kind, setKind] = useState('');
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const pushDays = settingsQ.data?.remPushDays ?? 3;
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [qi, setQi] = useState(0);
  const [note, setNote] = useState<ReminderRow | null>(null);
  const startQueue = (rows: ReminderRow[]) => {
    const seen = new Set<string>();
    const items = rows.filter((r) => r.cid).map((r) => ({ companyId: r.cid!, dealId: r.dealId, kind: msgKindFor(r.kind) }))
      .filter((x) => { const k = `${x.companyId}|${x.kind}`; if (seen.has(k)) return false; seen.add(k); return true; });
    if (!items.length) return showToast('Pick reminders for a customer first');
    setQi(0); setQueue(items);
  };
  const next = () => { if (queue && qi + 1 < queue.length) setQi(qi + 1); else { setQueue(null); setSel({}); } };
  const noteText = (r: ReminderRow) => {
    if ((r.kind === 'followup' || r.kind === 'quiet') && r.appId) {
      return appsQ.data?.find((a) => a.id === r.appId)?.lenderRemarks || 'No remarks on record for this file yet.';
    }
    if (r.kind === 'meeting' && r.meetId) {
      return meetingsQ.data?.find((m) => m.id === r.meetId)?.note || 'No notes added to this meeting yet.';
    }
    return r.sub || 'No further detail on this reminder.';
  };

  const today = new Date().toISOString().slice(0, 10);
  const moveOn = (rows: ReminderRow[], n: number) => {
    const apps = appsQ.data ?? [];
    let moved = 0;
    rows.filter((r) => MOVABLE.includes(r.kind) && r.appId).forEach((r) => {
      const app = apps.find((a) => a.id === r.appId); if (!app) return;
      const base = r.due && r.due > today ? r.due : today;
      updateApp.mutate({ app, changes: r.kind === 'followup' ? { nextActionDate: addDays(base, n) } : { snoozeUntil: addDays(today, n) } });
      moved++;
    });
    showToast(moved ? `Moved ${moved} on by ${n} day${n === 1 ? '' : 's'}` : 'Only follow-ups and quiet files can be moved');
  };

  const days = (REM_WIN.find((w) => w[0] === win) || REM_WIN[0])[2];
  const inWin = (r: ReminderRow) => (r.due ? (r.late ?? 999) <= days : win === 'all');

  const inWindow = useMemo(() => all.filter(inWin), [all, win]);
  const list = useMemo(() => inWindow.filter((r) => !kind || r.kind === kind), [inWindow, kind]);
  const counts = (k: string) => inWindow.filter((r) => r.kind === k).length;

  const selectableIds = list.filter((r) => r.cid).map((r) => r.id);
  const selCount = selectableIds.filter((id) => sel[id]).length;
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => sel[id]);

  const toggleAll = (checked: boolean) => {
    setSel((prev) => {
      const next = { ...prev };
      selectableIds.forEach((id) => (next[id] = checked));
      return next;
    });
  };

  const failed = queries.find((q) => q.isError);
  const loading = queries.some((q) => q.isPending);

  return (
    <>
      {queue && queue[qi] && (
        <CustomerComposer
          key={`${queue[qi].companyId}|${queue[qi].kind}|${qi}`}
          companyId={queue[qi].companyId} dealId={queue[qi].dealId} kind={queue[qi].kind}
          queue={queue.length > 1 ? { index: qi, total: queue.length, onSkip: next } : undefined}
          onSent={queue.length > 1 ? next : undefined}
          onClose={() => { setQueue(null); }}
        />
      )}
      {note && (
        <>
          <div className="overlay" onClick={() => setNote(null)} />
          <div className="modal" role="dialog" style={{ maxWidth: 480 }}>
            <div style={{ padding: '15px 18px 9px' }}>
              <div className="lbl">{(REM_KINDS[note.kind] || ['Reminder'])[0]}</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{note.title}</div>
            </div>
            <div style={{ padding: '0 18px 14px', fontSize: 13, whiteSpace: 'pre-wrap', color: 'var(--mut)' }}>{noteText(note)}</div>
            <div style={{ padding: '11px 18px', borderTop: '1px solid var(--line)', textAlign: 'right' }}>
              <button className="btn" onClick={() => setNote(null)}>Close</button>
            </div>
          </div>
        </>
      )}
      <div className="top">
        <div><h1>Reminders</h1><div className="subT">Everything due, in one queue</div></div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          <CommonActions />
        </div>
      </div>
      <div className="body">
        {failed ? (
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load reminders: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        ) : loading ? <div className="empty">Loading reminders…</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div className="fbar" style={{ gap: 9 }}>
            <div className="tabs">
              {REM_WIN.map(([k, l]) => (
                <button key={k} className={`tab${win === k ? ' on' : ''}`} onClick={() => setWin(k)}>{l}</button>
              ))}
            </div>
            <span style={{ fontSize: 12, color: 'var(--mut)' }}>
              {list.length} waiting{kind ? ` · ${REM_KINDS[kind][0].toLowerCase()}` : ''}
              {win !== 'all' && list.length === all.length && all.length > 0 ? ' · everything is already due' : ''}
            </span>
            <button className={`btn${selCount ? ' pri' : ' gh'}`} style={{ marginLeft: 'auto' }} disabled={!selCount} onClick={() => startQueue(list.filter((r) => sel[r.id]))}>
              <IconWhatsapp />Send today{selCount ? ` (${selCount})` : ''}
            </button>
            <button
              className="btn gh" title={`Push every selected follow-up out by ${pushDays} days`} disabled={!selCount}
              onClick={() => { moveOn(list.filter((r) => sel[r.id]), pushDays); setSel({}); }}
            >
              <IconClock />Send after {pushDays} day{pushDays === 1 ? '' : 's'}
            </button>
          </div>

          {selectableIds.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12, color: 'var(--mut)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={allSelected} onChange={(e) => toggleAll(e.target.checked)} /> Select all in view
              </label>
              {selCount > 0 && <button className="lnk" style={{ fontSize: 11 }} onClick={() => setSel({})}>Clear selection</button>}
              <span style={{ marginLeft: 'auto' }}>Manual only — nothing is sent unless you pick it and press Send</span>
            </div>
          )}

          {inWindow.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className={`fchip${kind ? '' : ' on'}`} onClick={() => setKind('')}>All</button>
              {Object.keys(REM_KINDS).filter((k) => counts(k)).map((k) => (
                <button key={k} className={`fchip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
                  <i style={{ background: REM_KINDS[k][1] }} />{REM_KINDS[k][0]}<b className="mono">{counts(k)}</b>
                </button>
              ))}
            </div>
          )}

          <div className="panel">
            {list.length ? list.slice(0, 60).map((r) => {
              const [lab, col] = REM_KINDS[r.kind] || ['Reminder', '#6B7684'];
              return (
                <div key={r.id} className="li remRow">
                  {r.cid ? (
                    <input
                      type="checkbox" checked={!!sel[r.id]} aria-label="Select this reminder"
                      style={{ marginRight: 2, flex: '0 0 auto' }}
                      onChange={(e) => setSel((prev) => ({ ...prev, [r.id]: e.target.checked }))}
                    />
                  ) : <span style={{ width: 19, flex: '0 0 auto' }} />}
                  <button
                    className="remKind" title={r.cid && ['status', 'docs', 'followup', 'quiet'].includes(r.kind) ? 'Click to see the message' : r.kind === 'meeting' ? 'Click to edit' : 'Click for details'}
                    style={{ color: col, background: col + '14', border: 'none', cursor: 'pointer' }}
                    onClick={() => (r.cid && ['status', 'docs', 'followup', 'quiet'].includes(r.kind) ? startQueue([r])
                      : r.kind === 'meeting' && r.meetId ? openMeeting({ id: r.meetId }) : setNote(r))}
                  >
                    {lab}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="hname">{r.title}</div>
                    <div className="hsub">{r.sub}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 11, width: 78, textAlign: 'right', color: r.late == null ? 'var(--dim)' : r.late < 0 ? 'var(--red)' : r.late === 0 ? 'var(--gold)' : 'var(--mut)' }}>
                    {r.due ? (r.late! < 0 ? `${-r.late!}d late` : r.late === 0 ? `today${r.time ? ' ' + r.time : ''}` : `in ${r.late}d`) : '—'}
                  </span>
                  <span style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                    {r.cid && r.kind === 'status' && <button className="btn gh" style={{ fontSize: 11 }} onClick={() => startQueue([r])}>Send</button>}
                    {MOVABLE.includes(r.kind) && <>
                      <button className="lnk" title="Move on 3 days" aria-label="Move on 3 days" style={{ fontSize: 11, fontWeight: 600 }} onClick={() => moveOn([r], 3)}>3d</button>
                      <button className="lnk" title="Move on a week" aria-label="Move on a week" style={{ fontSize: 11, fontWeight: 600 }} onClick={() => moveOn([r], 7)}>1w</button>
                    </>}
                  </span>
                </div>
              );
            }) : (
              <div className="empty">
                Nothing due{win === 'all' ? '' : ' in this window'}. {win === 'all' ? 'Every follow-up, update and renewal is clear.' : 'Try a longer window.'}
              </div>
            )}
          </div>

          <div style={{ fontSize: 12, color: 'var(--mut)', lineHeight: 1.7, padding: '0 2px' }}>
            <b>Manual:</b> nothing is chased on its own — tick the box on any reminder (or Select all), then choose <b>Send today</b> to
            open a draft for each customer, or <b>Send after {pushDays} days</b> to push the whole selection out instead. Only customers
            you have given a cadence show a status reminder. Change the push interval in Settings, or any single customer's cadence on their own page.
          </div>
        </div>
        )}
      </div>
    </>
  );
};

export default Reminders;
