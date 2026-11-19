import { Suspense, useEffect, useState, type FC } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { Toast, showToast } from '../shared/Toast';
import { AssistantPanel } from '../shared/AssistantPanel';
import { setAssistantOpener } from '../../lib/assistantBus';
import { exportBookCsv } from '../../lib/exportCsv';
import { meetingAtIso, useBook } from '../../lib/book';
import { useCreateMeeting, useDeleteMeeting } from '../../lib/mutations';
import { useAuth } from '../../context/AuthContext';
import { CommandPalette } from '../shared/CommandPalette';
import { MeetingModal } from '../shared/MeetingModal';
import { setMeetingOpener, type MeetingTarget } from '../../lib/meetingBus';
import { setComposeOpener, type ComposeTarget } from '../../lib/composeBus';
import { CustomerComposer } from '../shared/Composers';
import { NewCustomerModal } from '../customers/NewCustomerModal';
import { setNewCustomerOpener } from '../../lib/newCustomerBus';

export const AppLayout: FC = () => {
  const { currentUser, logout } = useAuth();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const book = useBook();
  const createMeeting = useCreateMeeting();
  const deleteMeeting = useDeleteMeeting();

  const [meetingFor, setMeetingFor] = useState<MeetingTarget | null>(null);
  const [composeFor, setComposeFor] = useState<ComposeTarget | null>(null);
  const [newCustomer, setNewCustomer] = useState<string | null>(null);

  useEffect(() => {
    setAssistantOpener(() => setAssistOpen(true));
    setMeetingOpener(setMeetingFor);
    setComposeOpener(setComposeFor);
    setNewCustomerOpener(setNewCustomer);
    return () => { setAssistantOpener(null); setMeetingOpener(null); setComposeOpener(null); setNewCustomerOpener(null); };
  }, []);

  const [railMini, setRailMini] = useState(() => {
    try { return localStorage.getItem('finotero.railMini') === '1'; } catch { return false; }
  });
  const toggleRail = () => setRailMini((m) => !m);
  useEffect(() => {
    try { localStorage.setItem('finotero.railMini', railMini ? '1' : '0'); } catch { }
  }, [railMini]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setRailMini((m) => !m);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAssistOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleExport = () => {
    if (!book.ready) { showToast('Still loading your book — try again in a moment'); return; }
    const n = exportBookCsv(book.companies, book.deals, book.applications, book.lenders, book.disbursements, book.docsByCompany);
    showToast(`Exported ${n} row${n === 1 ? '' : 's'} to CSV`);
  };

  return (
    <div className="shell">
      <Sidebar isAdmin={currentUser?.role === 'ADMIN'} userName={currentUser?.fullName} onExport={handleExport} onLogout={logout}
        collapsed={railMini} onToggle={toggleRail}
      />
      <main className="main">
        <Suspense fallback={<div className="empty" style={{ padding: 40, textAlign: 'center' }}>Loading…</div>}>
          <Outlet />
        </Suspense>
      </main>
      <Toast />
      <CommandPalette
        open={cmdOpen} onClose={() => setCmdOpen(false)}
        companies={book.companies} deals={book.deals} applications={book.applications} lenders={book.lenders}
      />
      <AssistantPanel
        open={assistOpen}
        onClose={() => setAssistOpen(false)}
        companies={book.companies}
        deals={book.deals}
        applications={book.applications}
        lenders={book.lenders}
        disbursements={book.disbursements}
        meetings={book.meetings}
        docsByCompany={book.docsByCompany}
        onAddMeeting={(m, who) => {
          const deal = who.type === 'cust'
            ? book.deals.filter((d) => d.companyId === who.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
            : undefined;
          const lender = who.type === 'lender' ? book.lenders.find((l) => l.name === who.id) : undefined;
          createMeeting.mutate({
            title: m.title, kind: m.kind, meetingAt: meetingAtIso(m.date, m.time), note: m.note || null,
            link: m.link ?? null, dealId: deal?.id ?? null, lenderId: lender?.id ?? null,
          });
        }}
        onDeleteMeeting={(id) => deleteMeeting.mutate(id)}
        onEditMeeting={(id) => setMeetingFor({ id })}
      />
      {composeFor && (
        <CustomerComposer
          key={JSON.stringify(composeFor)} companyId={composeFor.companyId} kind={composeFor.kind} channel={composeFor.channel}
          onClose={() => setComposeFor(null)}
        />
      )}
      {newCustomer !== null && <NewCustomerModal initialName={newCustomer} onClose={() => setNewCustomer(null)} />}
      {meetingFor && <MeetingModal key={JSON.stringify(meetingFor)} target={meetingFor} onClose={() => setMeetingFor(null)} />}
    </div>
  );
};

export default AppLayout;