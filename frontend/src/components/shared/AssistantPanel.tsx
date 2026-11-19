import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtD } from '../../types/pipeline';
import {
  suggestFor, icsFor, gcalLink,
  type Meeting, type Suggestion,
} from '../../lib/assistantParsing';
import { escapeHtml as esc, parseInstruction, runIntent } from '../../lib/assistantIntents';
import { openMeeting } from '../../lib/meetingBus';
import { openCompose } from '../../lib/composeBus';
import { docProgress, useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals } from '../../lib/queries';
import { canTransition, useChangeApplicationStatus, useUpdateDeal } from '../../lib/mutations';
import { isSettled, stg } from '../../types/pipeline';
import { IconX, IconRefresh, IconDownload } from '../icons/icon';
import type { Company } from '../../types/company';
import type { Deal, Application, Disbursement } from '../../types/deal';
import type { Lender } from '../../types/lender';
import type { DocRecord } from '../../types/documents';
import type { EntityHit } from '../../lib/fuzzySearch';

interface LogEntry { html: string; me: boolean }

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  companies: Company[];
  deals: Deal[];
  applications: Application[];
  lenders: Lender[];
  disbursements: Disbursement[];
  meetings: Meeting[];
  docsByCompany: Record<string, Record<string, DocRecord>>;
  onAddMeeting: (m: Meeting, who: EntityHit) => void;
  onDeleteMeeting: (id: string) => void;
  onEditMeeting: (id: string) => void;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

export const AssistantPanel: FC<AssistantPanelProps> = ({
  open, onClose, companies, deals, applications, lenders, disbursements, meetings, docsByCompany, onAddMeeting, onDeleteMeeting, onEditMeeting,
}) => {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [sugI, setSugI] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 0); }, [open]);

  const upcoming = useMemo(
    () => meetings.filter((m) => m.date >= todayISO()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [meetings],
  );
  const suggestions = useMemo<Suggestion[]>(
    () => (open ? suggestFor(text, companies, applications, lenders) : []),
    [open, text, companies, applications, lenders],
  );

  const say = (html: string, me = false) => setLog((prev) => [...prev, { html, me }]);
  const appsQ = useApplications();
  const dealsQ = useDeals();
  const companiesQ = useCompanies();
  const checklistQ = useChecklistItems();
  const allDocsQ = useAllCompanyDocuments();
  const changeStatus = useChangeApplicationStatus();
  const updateDeal = useUpdateDeal();
  const openElsewhere = (fn: () => void) => { onClose(); fn(); };

  const send = () => {
    const t = text.trim();
    if (!t) return;
    say(esc(t), true);
    setText('');

    const p = parseInstruction(t, companies, deals, applications, lenders);

    if (p.kind === 'schedule') {
      if (!p.who || p.who.type !== 'cust' || !p.when) {
        say('Opening the schedule form with what I understood — fill in the rest there.');
        const lenderId = p.who?.type === 'lender' ? lenders.find((l) => l.name === p.who!.id)?.id : undefined;
        openElsewhere(() => openMeeting({
          companyId: p.who?.type === 'cust' ? p.who.id : undefined, lenderId, kind: p.type, date: p.when?.date, time: p.when?.time,
        }));
        return;
      }
      const label = p.type === 'meeting' ? 'Meeting' : p.type === 'call' ? 'Call' : p.type === 'visit' ? 'Visit' : 'Follow up';
      const m: Meeting = { id: crypto.randomUUID(), kind: p.type, date: p.when.date, time: p.when.time, title: `${label} — ${p.who.label}`, note: '' };
      onAddMeeting(m, p.who);
      say(`Scheduled <b>${esc(m.title)}</b> for <b>${fmtD(m.date)}</b>${m.time ? ` at ${m.time}` : ''}.`);
      return;
    }

    if (p.kind === 'message') {
      if (p.who?.type !== 'cust') { say('Which customer? e.g. <b>whatsapp Acme Corp docs</b>.'); return; }
      const cid = p.who.id;
      say(`Drafting a ${p.mkind === 'docs' ? 'documents-pending' : p.mkind === 'status' ? 'status' : 'follow-up'} message to <b>${esc(p.who.label)}</b>.`);
      openElsewhere(() => openCompose({ companyId: cid, kind: p.mkind, channel: p.ch === 'email' ? 'email' : 'whatsapp' }));
      return;
    }

    if (p.kind === 'stage') {
      if (p.who?.type !== 'cust') { say(`Whose file goes to <b>${esc(p.stName)}</b>? e.g. <b>mark Acme Corp HDFC sanctioned</b>.`); return; }
      const cid = p.who.id;
      const live = (appsQ.data ?? []).filter((a) => a.companyId === cid && !isSettled(a.status)
        && (!p.lender || (a.lenderName ?? '').toLowerCase() === p.lender.toLowerCase()));
      if (!live.length) { say(`No live file for <b>${esc(p.who.label)}</b>${p.lender ? ` with <b>${esc(p.lender)}</b>` : ''}.`); return; }
      if (live.length > 1) {
        say(`<b>${esc(p.who.label)}</b> has ${live.length} live files — say which lender: ${live.map((a) => `<b>${esc(a.lenderName || 'Lender')}</b>`).join(', ')}.`);
        return;
      }
      const app = live[0];
      const where = `<b>${esc(p.who.label)} × ${esc(app.lenderName || 'Lender')}</b>`;
      if (app.status === p.stId) { say(`${where} is already at <b>${esc(p.stName)}</b>.`); return; }
      if (!canTransition(app.status, p.stId, app.holdFromStatus)) {
        say(`${where} is at <b>${esc(stg(app.status).name)}</b> — it can't go straight to <b>${esc(p.stName)}</b>. Open the file to take it step by step.`);
        return;
      }
      changeStatus.mutate({ app, to: p.stId }, { onSuccess: () => say(`Moved ${where} to <b>${esc(p.stName)}</b>.`) });
      return;
    }

    if (p.kind === 'pending') {
      const c = p.who?.type === 'cust' ? companiesQ.data?.find((x) => x.id === p.who!.id) : undefined;
      if (!c) { say('Which customer? e.g. <b>documents pending for Acme Corp</b>.'); return; }
      const d = docProgress(c.entityType, checklistQ.data ?? [], (allDocsQ.data ?? []).filter((x) => x.companyId === c.id),
        (appsQ.data ?? []).filter((a) => a.companyId === c.id));
      const owed = [...d.query, ...d.pending];
      say(`<b>${esc(c.name)}</b> — ${d.inHand.length} of ${d.need.length} documents in hand${d.beforeLogin ? ' (pre-login set)' : ''}.`
        + (owed.length ? `<div style="margin-top:8px;line-height:1.8;font-size:12px">${owed.slice(0, 12).map((x) => `• ${esc(x)}`).join('<br>')}</div>` : ' Nothing outstanding.')
        + (d.beforeLogin && d.later ? `<div style="margin-top:6px;font-size:11px;color:var(--dim)">${d.later} more once a file reaches Login.</div>` : ''));
      return;
    }

    if (p.kind === 'note') {
      if (p.who?.type !== 'cust') { say('Note for which customer? e.g. <b>note Acme Corp: promoter travelling</b>.'); return; }
      if (!p.text.trim()) { say('What should the note say?'); return; }
      const cid = p.who.id;
      const mine = (dealsQ.data ?? []).filter((d) => d.companyId === cid).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const deal = mine.find((d) => (appsQ.data ?? []).some((a) => a.dealId === d.id && !isSettled(a.status))) ?? mine[0];
      if (!deal) { say(`<b>${esc(p.who.label)}</b> has no deal to note this on.`); return; }
      const stamp = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const remarks = [deal.remarks?.trim(), `${stamp}: ${p.text.trim()}`].filter(Boolean).join('\n');
      const label = p.who.label;
      updateDeal.mutate({ deal, changes: { remarks } }, { onSuccess: () => say(`Noted on <b>${esc(label)}</b>.`) });
      return;
    }

    if (p.kind === 'unsure') {
      say('I wasn’t sure if that’s a question or a task. Ask about a customer, e.g. <b>status of Acme Corp</b>, or schedule with <b>meet Acme Corp tomorrow 4pm</b>.');
      return;
    }

    const result = runIntent(p, companies, deals, applications, lenders, disbursements, docsByCompany);
    say(result.say);
    if (result.navigateTo && (p.kind === 'nav' || p.kind === 'view' || p.kind === 'openfile' || p.kind === 'newcust')) {
      onClose();
      navigate(result.navigateTo);
    }
  };

  const applySuggestion = (s: Suggestion) => { setText(s.value); inputRef.current?.focus(); };

  if (!open) return null;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="assist">
        <div className="assistTop">
          <div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>Assistant</div>
            <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>Type an instruction — schedule, message, move a file, or jump somewhere</div>
          </div>
          <button className="btn gh" onClick={onClose}><IconX /></button>
        </div>

        <div className="assistBody">
          {log.map((l, i) => (
            <div key={i} className={`bub ${l.me ? 'me' : 'bot'}`} dangerouslySetInnerHTML={{ __html: l.html }} />
          ))}
          {!log.length && (
            <div className="bub bot">
              I can do a few things from one line:
              <div style={{ marginTop: 8, lineHeight: 1.85, fontSize: 12 }}>
                <b>meet</b> Acme Corp tomorrow 4pm &nbsp;·&nbsp; <b>call</b> Acme Corp friday<br />
                <b>whatsapp</b> Acme Corp docs &nbsp;·&nbsp; <b>email</b> Acme Corp status<br />
                <b>mark</b> Acme Corp HDFC sanctioned<br />
                <b>note</b> Acme Corp: promoter travelling till Monday<br />
                <b>status of</b> Acme Corp<br />
                <b>documents pending for</b> Acme Corp<br />
                <b>how many</b> sanctions this month<br />
                <b>show</b> customers &nbsp;·&nbsp; <b>ICICI Acme Corp</b> opens that file
              </div>
            </div>
          )}
          {upcoming.length > 0 && (
            <>
              <div className="lbl" style={{ margin: '14px 0 7px' }}>Upcoming</div>
              {upcoming.slice(0, 6).map((m) => (
                <div className="meetRow" key={m.id}>
                  <span className="mono meetD">{fmtD(m.date)}<br /><span style={{ color: 'var(--dim)' }}>{m.time || ''}</span></span>
                  <span style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} title="Edit" onClick={() => onEditMeeting(m.id)}>
                    <div style={{ fontWeight: 600, fontSize: 12 }}>{m.title}</div>
                    {m.note && <div style={{ fontSize: 11, color: 'var(--mut)' }}>{m.note}</div>}
                  </span>
                  <a className="lnk" href={gcalLink(m)} target="_blank" rel="noopener noreferrer" title="Add to Google Calendar"><IconRefresh /></a>
                  <button
                    className="lnk" title="Download .ics" aria-label="Download .ics"
                    onClick={() => {
                      const url = URL.createObjectURL(new Blob([icsFor(m)], { type: 'text/calendar' }));
                      const el = document.createElement('a'); el.href = url; el.download = `${m.title}.ics`; el.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <IconDownload />
                  </button>
                  <button className="lnk" title="Remove" aria-label="Remove" onClick={() => onDeleteMeeting(m.id)}><IconX /></button>
                </div>
              ))}
            </>
          )}
        </div>

        <div className="assistFoot">
          {suggestions.length > 0 && (
            <div className="sugs">
              {suggestions.slice(0, 8).map((s, i) => (
                <button key={i} className={`sug${i === sugI ? ' on' : ''}`} onClick={() => applySuggestion(s)}>
                  {s.label}<span className="sugH">{s.hint}</span>
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              ref={inputRef}
              value={text}
              placeholder="e.g. meet Acme Corp tomorrow 4pm — ↑↓ to pick a suggestion, Tab to fill it in"
              style={{ flex: 1 }}
              onChange={(e) => { setText(e.target.value); setSugI(0); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') send();
                if (e.key === 'ArrowDown' && suggestions.length) { e.preventDefault(); setSugI((p) => Math.min(suggestions.length - 1, p + 1)); }
                if (e.key === 'ArrowUp' && suggestions.length) { e.preventDefault(); setSugI((p) => Math.max(0, p - 1)); }
                if (e.key === 'Tab' && suggestions[sugI]) { e.preventDefault(); applySuggestion(suggestions[sugI]); }
              }}
            />
            <button className="btn pri" onClick={send}>Send</button>
          </div>
        </div>
      </aside>
    </>
  );
};
