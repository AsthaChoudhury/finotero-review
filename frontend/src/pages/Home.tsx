import { useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeroCard } from '../components/shared/HeroCard';
import { Panel } from '../components/shared/Panel';
import { PipelineRow, type PipelineStep } from '../components/shared/PipelineRow';
import { ListItem } from '../components/shared/ListItem';
import { FilterChips } from '../components/shared/FilterChips';
import { fmtA, fmtD } from '../types/pipeline';
import { IconSpark } from '../components/icons/icon';
import { SourcesBar } from '../components/shared/SourcesBar';
import { CommonActions } from '../components/shared/CommonActions';
import { NewlyAssigned } from '../components/shared/NewlyAssigned';
import {
  useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals, useDisbursements, useLenders, useMeetings, useProducts,
} from '../lib/queries';
import { toMeeting } from '../lib/book';
import { buildHomeSummary } from '../lib/homeSummary';
import { errorMessage } from '../lib/api';
import { canTransition, useChangeApplicationStatus } from '../lib/mutations';
import { openMeeting } from '../lib/meetingBus';

const NEXT_STEPS: Record<string, { label: string; to: string }[]> = {
  meeting: [{ label: 'Mandate signed', to: 'mandate' }, { label: 'Not interested', to: 'custrej' }],
  mandate: [{ label: 'Mandate signed', to: 'docs' }, { label: 'Not interested', to: 'custrej' }],
  docs: [{ label: 'Docs complete', to: 'login' }, { label: 'Park', to: 'hold' }],
  login: [{ label: 'Awaiting feedback', to: 'feedback' }, { label: 'Rejected', to: 'rejected' }],
  feedback: [{ label: 'Queries raised', to: 'queries' }, { label: 'Sanctioned', to: 'sanction' }, { label: 'Rejected', to: 'rejected' }],
  queries: [{ label: 'Queries answered', to: 'feedback' }, { label: 'PD call set', to: 'pd' }, { label: 'Rejected', to: 'rejected' }],
  pd: [{ label: 'PD done', to: 'sanction' }, { label: 'Rejected', to: 'rejected' }],
  legal: [{ label: 'Vetting done', to: 'sanction' }, { label: 'Park', to: 'hold' }],
  sanction: [{ label: 'Term sheet in', to: 'ts' }, { label: 'Rejected', to: 'rejected' }, { label: 'Park', to: 'hold' }],
  ts: [{ label: 'TS accepted', to: 'disbpend' }, { label: 'Customer dropped', to: 'custrej' }],
  disbpend: [{ label: 'Money received', to: 'disbursed' }, { label: 'Park', to: 'hold' }],
};

const stepsFor = (status: string, move: (to: string) => void): PipelineStep[] =>
  (NEXT_STEPS[status] || []).filter((s) => canTransition(status, s.to)).map((s) => ({
    label: s.label,
    variant: s.to === 'disbursed' ? 'go' : ['rejected', 'custrej'].includes(s.to) ? 'no' : 'default',
    onClick: () => move(s.to),
  }));

const delta = (a: number, b: number, lastMonthShort: string) => {
  if (b === 0) return a ? { text: 'new', color: 'var(--teal)' } : { text: '—', color: undefined };
  const p = Math.round(((a - b) / b) * 100);
  return { text: `${p >= 0 ? '+' : ''}${p}% vs ${lastMonthShort}`, color: p >= 0 ? 'var(--teal)' : 'var(--red)' };
};

export const Home: FC = () => {
  const companies = useCompanies();
  const deals = useDeals();
  const applications = useApplications();
  const lenders = useLenders();
  const products = useProducts();
  const disbursements = useDisbursements();
  const meetings = useMeetings();
  const checklist = useChecklistItems();
  const companyDocs = useAllCompanyDocuments();
  const all = [companies, deals, applications, lenders, products, disbursements, meetings, checklist, companyDocs];

  const navigate = useNavigate();
  const changeStatus = useChangeApplicationStatus();
  const waitingRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef<HTMLDivElement>(null);
  const scrollTo = (el: HTMLDivElement | null) => el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const move = (appId: string) => (to: string) => {
    const app = applications.data?.find((a) => a.id === appId);
    if (app) changeStatus.mutate({ app, to });
  };
  const rowLinks = (r: { appId: string; companyId: string; lender: string }) => ({
    onOpenFile: () => navigate(`/file/${r.appId}`),
    onOpenCustomer: () => navigate(`/customers/${r.companyId}`),
    onOpenLender: () => r.lender && navigate(`/lenders/${encodeURIComponent(r.lender)}`),
  });
  const [tipsOn, setTipsOn] = useState(true);
  const [stageFilter, setStageFilter] = useState('');
  const month = new Date().toLocaleString('en', { month: 'long' });

  const d = useMemo(() => (
    companies.data && deals.data && applications.data && lenders.data && products.data
      && disbursements.data && meetings.data && checklist.data && companyDocs.data
      ? buildHomeSummary({
        companies: companies.data, deals: deals.data, applications: applications.data, lenders: lenders.data,
        products: products.data, disbursements: disbursements.data, meetings: meetings.data.map(toMeeting),
        checklist: checklist.data, companyDocs: companyDocs.data,
      })
      : null
  ), [companies.data, deals.data, applications.data, lenders.data, products.data, disbursements.data, meetings.data, checklist.data, companyDocs.data]);

  const needsStageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    d?.needs.forEach((n) => { counts[n.status] = (counts[n.status] || 0) + 1; });
    return counts;
  }, [d]);

  const header = (
    <div className="top">
      <div>
        <h1>Overview</h1>
        <div className="subT">Where your book stands today</div>
      </div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
        <CommonActions />
      </div>
    </div>
  );

  const failed = all.find((q) => q.isError);
  if (failed) {
    return (
      <>
        {header}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load your book: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => all.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }

  if (!d) {
    return (
      <>
        {header}
        <div className="body"><div className="empty">Loading your book…</div></div>
      </>
    );
  }

  const needs = stageFilter ? d.needs.filter((n) => n.status === stageFilter) : d.needs;

  return (
    <>
      {header}

      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <NewlyAssigned />
          <div className="heroBand">
            <HeroCard
              lead
              label="Sanctioned · not yet disbursed"
              value={fmtA(d.waitingVal)}
              valueColor="var(--gold)"
              valueSize="big"
              sub={`${d.waitingCount} file${d.waitingCount === 1 ? '' : 's'} overdue${d.oldestDays ? ` · oldest ${d.oldestDays} days` : ''}`}
              foot={d.waitingCount ? undefined : 'Every sanctioned file has been disbursed.'}
              onClick={() => scrollTo(waitingRef.current)}
            />
            <HeroCard
              label="Closest to closing"
              value={fmtA(d.likelyVal)}
              valueColor="#9C8420"
              sub={`${d.likelyCount} at sanction or term sheet`}
              foot={`${d.disbPendCount} more awaiting disbursement`}
              onClick={() => scrollTo(closingRef.current)}
            />
            <HeroCard
              label={`Disbursed · ${month}`}
              value={fmtA(d.disbMTD)}
              valueColor="var(--gold)"
              sub={`${fmtA(d.disbFY)} so far this FY`}
              foot={`${d.liveCount} files live · ${fmtA(d.pipeVal)} in play`}
              onClick={() => navigate('/deals')}
            />
            <HeroCard
              label="Gone quiet"
              value={d.stuckCount}
              valueColor={d.stuckCount ? 'var(--red)' : 'var(--teal)'}
              sub="no movement in 7+ days"
              foot={d.dueCount ? `${d.dueCount} follow-up${d.dueCount === 1 ? '' : 's'} due` : 'no follow-ups due'}
              onClick={() => navigate('/customers?scope=stalled')}
            />
          </div>

          {d.freshCustomers.length > 0 && (
            <div className="panel newPanel">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <span className="newBadge"><IconSpark />New this week</span>
                {d.freshCustomers.length} customer{d.freshCustomers.length === 1 ? '' : 's'} added in the last 7 days
                <span className="mono" style={{ marginLeft: 'auto', letterSpacing: 0, textTransform: 'none', fontSize: 12, color: 'var(--mut)' }}>
                  {fmtA(d.freshCustomers.reduce((s, c) => s + (c.amt || 0), 0))} of requirement
                </span>
              </h3>
              <div style={{ display: 'flex', gap: 9, overflowX: 'auto', padding: '0 15px 14px' }}>
                {d.freshCustomers.slice(0, 8).map((c) => (
                  <button key={c.id} className="newCard" onClick={() => navigate(`/customers/${c.id}`)}>
                    <div style={{ fontWeight: 600, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 3 }}>{c.product || '—'} · {fmtA(c.amt)}</div>
                    <div style={{ fontSize: 11, color: c.lenderCount ? 'var(--mut)' : 'var(--red)', marginTop: 5 }}>
                      {c.lenderCount ? `${c.lenderCount} lender${c.lenderCount === 1 ? '' : 's'} logged` : 'no lender yet'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 4 }}>
                      added {c.daysAgo === 0 ? 'today' : `${c.daysAgo}d ago`}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tipsOn && (
            <div className="tipBar">
              <IconSpark />
              <div style={{ flex: 1 }}>
                Press <b className="mono">⌘K</b> to jump anywhere, <b className="mono">⌘J</b> for the assistant,
                and drag cards between columns on Deals to move a stage.
              </div>
              <button className="btn gh" style={{ fontSize: 11 }} onClick={() => setTipsOn(false)}>Got it</button>
            </div>
          )}

          <div ref={waitingRef} style={{ scrollMarginTop: 12 }}>
          <Panel
            title={`Sanctioned but not disbursed — from ${month} or earlier, or sitting 21+ days`}
            headerExtra={<span className="mono" style={{ color: 'var(--gold)', letterSpacing: 0, fontSize: 12, textTransform: 'none' }}>{fmtA(d.waitingVal)}</span>}
          >
            {d.waiting.length ? d.waiting.map((w) => (
              <PipelineRow
                key={w.appId}
                customerName={w.customerName}
                lenderName={w.lender}
                status={w.status}
                subLine={w.outcomeDate ? `sanctioned ${fmtD(w.outcomeDate)}` : 'no date on file'}
                steps={stepsFor(w.status, move(w.appId))}
                {...rowLinks(w)}
                rightBadge={
                  <span className="hage mono" style={{ color: w.ageDays == null ? 'var(--dim)' : w.ageDays > 60 ? 'var(--red)' : w.ageDays > 30 ? 'var(--amber)' : 'var(--mut)' }}>
                    {w.ageDays == null ? 'no date' : `${w.ageDays}d`}
                  </span>
                }
                rightValue={fmtA(w.value)}
              />
            )) : <div className="empty">No sanctioned file is overdue.</div>}
          </Panel>
          </div>

          <div className="grid2" style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 13, alignItems: 'start' }}>
            <Panel
              title={<>Follow-ups due and stalled files
                <span style={{ fontWeight: 400, color: 'var(--dim)', fontSize: 12 }}>
                  {needs.length > 5 ? `top 5 of ${needs.length}` : `${needs.length} open`}
                </span>
              </>}
              headerExtra={<FilterChips counts={needsStageCounts} active={stageFilter} compact onChange={setStageFilter} />}
            >
              {needs.length ? needs.slice(0, 5).map((n) => (
                <PipelineRow
                  key={n.appId}
                  customerName={n.customerName}
                  lenderName={n.lender}
                  status={n.status}
                  subLine={n.kind === 'due' && n.nextAction ? n.nextAction : undefined}
                  steps={stepsFor(n.status, move(n.appId))}
                  {...rowLinks(n)}
                  rightBadge={
                    <span className="mono" style={{ fontSize: 11, color: n.kind === 'due' ? (n.daysUntilOrQuiet < 0 ? 'var(--red)' : n.daysUntilOrQuiet === 0 ? 'var(--gold)' : 'var(--mut)') : 'var(--red)' }}>
                      {n.kind === 'due'
                        ? (n.daysUntilOrQuiet < 0 ? `${-n.daysUntilOrQuiet}d late` : n.daysUntilOrQuiet === 0 ? 'today' : `in ${n.daysUntilOrQuiet}d`)
                        : `${n.daysUntilOrQuiet}d quiet`}
                    </span>
                  }
                />
              )) : <div className="empty">No follow-ups due and nothing stalled.</div>}
            </Panel>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div ref={closingRef} style={{ scrollMarginTop: 12 }}>
              <Panel title="Closest to closing">
                {d.closing.length ? d.closing.slice(0, 4).map((c) => (
                  <ListItem
                    key={c.appId}
                    leading={<span className="dotc" style={{ background: '#9C8420' }} />}
                    title={<div className="pairLine"><span className="hname">{c.customerName}</span><span className="pairX">×</span><span className="hname lend">{c.lender}</span></div>}
                    sub={c.status}
                    onClick={() => navigate(`/file/${c.appId}`)}
                    trailing={<span className="mono" style={{ fontWeight: 500, color: '#9C8420' }}>{fmtA(c.value)}</span>}
                  />
                )) : <div className="empty">Nothing at sanction or term sheet yet.</div>}
              </Panel>
              </div>

              <Panel title="Renewals inside 90 days">
                {d.renewals.length ? d.renewals.slice(0, 4).map((r) => (
                  <ListItem
                    key={r.companyId}
                    title={r.customerName}
                    sub={`${r.lender || 'no lender on file'} · ${r.renewalStatus || 'Due'}`}
                    onClick={() => navigate(`/customers/${r.companyId}`)}
                    trailing={<span className="mono" style={{ fontSize: 11, color: r.daysUntil < 0 ? 'var(--red)' : r.daysUntil <= 30 ? 'var(--gold)' : 'var(--mut)' }}>{r.daysUntil < 0 ? `${-r.daysUntil}d over` : `${r.daysUntil}d`}</span>}
                  />
                )) : <div className="empty">No renewal dates set. Add one on any customer to start tracking trail income.</div>}
              </Panel>

              <Panel
                title="Your schedule"
                headerExtra={<button className="btn gh" style={{ fontSize: 11, fontWeight: 400, color: 'var(--gold)' }} onClick={() => openMeeting()}><IconSpark />Schedule something</button>}
              >
                {d.schedule.length ? d.schedule.slice(0, 4).map((m) => (
                  <ListItem
                    key={m.id}
                    leading={<span className="mono" style={{ width: 64, flex: '0 0 64px', fontSize: 11, color: 'var(--mut)' }}>{fmtD(m.date)}<br /><span style={{ color: 'var(--dim)' }}>{m.time}</span></span>}
                    title={m.title}
                    sub={m.note.slice(0, 64)}
                    onClick={() => openMeeting({ id: m.id })}
                    trailing={<span className="mono" style={{ fontSize: 11, color: 'var(--dim)' }}>{m.daysUntil === 0 ? 'today' : m.daysUntil === 1 ? 'tomorrow' : `in ${m.daysUntil}d`}</span>}
                  />
                )) : <div className="empty" style={{ padding: 16 }}>Nothing scheduled. Use "Schedule something", or tell the assistant — "meet Acme Corp tomorrow 4pm".</div>}
              </Panel>
            </div>
          </div>

          <div className="kpis">
            {(() => {
              const lastMonthShort = new Date(new Date().setMonth(new Date().getMonth() - 1)).toLocaleString('en', { month: 'short' });
              const dLogin = delta(d.kpi.loginsM, d.kpi.loginsLM, lastMonthShort);
              const dSanc = delta(d.kpi.sancM, d.kpi.sancLM, lastMonthShort);
              const dDisb = delta(d.disbMTD, d.kpi.disbLM, lastMonthShort);
              const items: { l: string; v: string | number; s: ReactNode; c?: string; to: string }[] = [
                { l: `Logins · ${month.slice(0, 3)}`, v: d.kpi.loginsM, s: <span style={{ color: dLogin.color }}>{dLogin.text}</span>, to: '/deals' },
                { l: `Sanctions · ${month.slice(0, 3)}`, v: d.kpi.sancM, s: <span style={{ color: dSanc.color }}>{dSanc.text}</span>, c: '#9C8420', to: '/deals' },
                { l: `Disbursed · ${month.slice(0, 3)}`, v: fmtA(d.disbMTD), s: <span style={{ color: dDisb.color }}>{dDisb.text}</span>, c: 'var(--gold)', to: '/products' },
                { l: 'Win rate', v: `${d.kpi.winRate}%`, s: `${d.kpi.wonCount} won · ${d.kpi.lostCount} lost`, to: '/lenders' },
                { l: 'Median TAT', v: d.kpi.medianTatDays != null ? `${d.kpi.medianTatDays}d` : '—', s: 'login to outcome', c: d.kpi.medianTatDays != null && d.kpi.medianTatDays > 30 ? 'var(--red)' : undefined, to: '/lenders' },
              ];
              return items.map((it, i) => (
                <div className="kpi clk" key={i} onClick={() => navigate(it.to)}>
                  <div className="lbl">{it.l}</div>
                  <div className="v mono" style={it.c ? { color: it.c } : undefined}>{it.v}</div>
                  <div className="s">{it.s}</div>
                </div>
              ));
            })()}
          </div>

          <Panel title="Your book at a glance">
            <div style={{ padding: '0 18px 16px', display: 'flex', flexWrap: 'wrap', gap: 11 }}>
              {[
                ['Customers in book', d.customerCount, `${d.openDeals} with a live file`, '/customers?scope=all'],
                ['Live files', d.liveCount, `${fmtA(d.pipeVal)} Cr in play`, '/deals'],
                ['Disbursed this month', `${fmtA(d.disbMTD)} Cr`, `${fmtA(d.disbFY)} Cr this FY`, '/products'],
                ['Documents pending', d.docPendingCount, `customer${d.docPendingCount === 1 ? '' : 's'} still owe something`, '/documents'],
                ['Follow-ups overdue', d.overdueFollowups, d.overdueFollowups ? 'needs a nudge today' : 'all caught up', '/reminders'],
                ['Missing contact info', d.missingContactCount, d.missingContactCount ? 'no phone or email on file' : 'every customer reachable', '/customers?scope=all'],
              ].map(([l, v, s, to], i) => (
                <div key={i} className="glance clk" onClick={() => navigate(String(to))} style={{ flex: 1, minWidth: 170, border: '1px solid var(--line)', borderRadius: 12, padding: '13px 15px', background: '#fff' }}>
                  <div className="lbl">{l}</div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-.6px', marginTop: 6 }}>{v}</div>
                  <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 4 }}>{s}</div>
                </div>
              ))}
            </div>
          </Panel>

          <div className="grid2" style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 13, alignItems: 'start' }}>
            <Panel title={`Live pipeline by phase · ${d.liveCount} files · ${fmtA(d.pipeVal)}`}>
              <div style={{ padding: '2px 17px 15px' }}>
                <div className="pstrip">
                  {d.phases.map((p, i) => (
                    p.value ? <div key={i} style={{ flex: p.value, background: p.c }} title={`${p.name} — ${fmtA(p.value)}`} /> : null
                  ))}
                </div>
                <div className="plegend">
                  {d.phases.map((p, i) => (
                    <div className="pleg" key={i} style={{ cursor: 'pointer' }} onClick={() => navigate('/deals')}>
                      <i style={{ background: p.c }} />
                      <div><div>{p.name}</div><div className="pv mono">{p.count} file{p.count === 1 ? '' : 's'} · {fmtA(p.value)}</div></div>
                    </div>
                  ))}
                </div>
              </div>
            </Panel>

            <Panel title="Connected sources">
              <div style={{ padding: '0 12px 12px' }}>
                <SourcesBar sources={d.sources} />
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
};

export default Home;
