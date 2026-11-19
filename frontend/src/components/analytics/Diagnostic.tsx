import { useMemo, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { Panel } from '../shared/Panel';
import { fmtD } from '../../types/pipeline';
import { showToast } from '../shared/Toast';
import {
  BLANK, DEMO, DG_FIELDS, analyse, cr, days, isDiag, pct, summarise,
  type DgFigures, type DgNumField, type DiagData, type Diagnosis, type StoredDiag,
} from '../../lib/diagnostic';
import { extractFigures, readStatements, UNITS, type ReadResult, type Unit } from '../../lib/statementReader';
import { useApplications, useCompanies, useCreditAnalyses, useDeals, type ApiCreditAnalysis } from '../../lib/queries';
import { useDeleteCreditAnalysis, useSaveCreditAnalysis, useUpdateCreditAnalysis } from '../../lib/mutations';
import { useAuth } from '../../context/AuthContext';
import type { ParsedReport } from '../../types/creditAnalysis';

const SEV_COL: Record<number, string> = { 3: 'var(--red)', 2: 'var(--amber)', 1: 'var(--teal)' };
const SEV_LBL: Record<number, string> = { 3: 'Act', 2: 'Watch', 1: 'Opening' };

export const DiagnosticBoard: FC<{ onOpen: (t: { id?: string; companyId?: string; demo?: boolean }) => void }> = ({ onOpen }) => {
  const navigate = useNavigate();
  const analysesQ = useCreditAnalyses();
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [pick, setPick] = useState('');

  const rows = useMemo(() => (analysesQ.data ?? []).filter(isDiag).map((a) => ({ a, s: summarise(a.parsedData.f) }))
    .filter((r): r is { a: StoredDiag; s: NonNullable<ReturnType<typeof summarise>> } => !!r.s)
    .sort((x, y) => (y.s.wedge - x.s.wedge) || (y.s.gap - x.s.gap)), [analysesQ.data]);
  const workable = useMemo(() => {
    const ids = new Set((dealsQ.data ?? []).filter((d) => isAdmin || d.assignedToId === currentUser?.id).map((d) => d.companyId));
    return (companiesQ.data ?? []).filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [dealsQ.data, companiesQ.data, isAdmin, currentUser?.id]);
  const totalGap = rows.reduce((s, r) => s + Math.max(0, r.s.gap), 0);

  return (
    <>
      <Panel>
        <div style={{ padding: 18 }}>
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 3 }}>Run a financing diagnostic</div>
          <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 12, lineHeight: 1.7, maxWidth: 680 }}>
            Two years of audited financials in — the working capital the business actually needs, what a bank will
            lend against it (Tandon Method II), the gap between the two, and what to sell into it. Upload the
            statements (PDF, Excel or Word) or type the figures.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ fontSize: 12, minWidth: 240 }} aria-label="Customer">
              <option value="">Choose a customer…</option>
              {workable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button
              className="btn pri" disabled={!pick}
              onClick={() => { const existing = rows.find((r) => r.a.companyId === pick); onOpen(existing ? { id: existing.a.id } : { companyId: pick }); }}
            >
              {rows.some((r) => r.a.companyId === pick) ? 'Open their diagnostic' : 'Start'}
            </button>
            <button className="btn gh" onClick={() => onOpen({ demo: true })}>See it with example figures</button>
          </div>
        </div>
      </Panel>

      {analysesQ.isError && <div className="empty" style={{ color: 'var(--red)' }}>Couldn’t load diagnostics.</div>}
      {rows.length > 0 ? (
        <Panel title={<>Where the money is <span style={{ fontWeight: 400, color: 'var(--dim)', fontSize: 12 }}>
          {rows.length} customer{rows.length === 1 ? '' : 's'} · {cr(totalGap, 0)} of funding gap</span></>}
        >
          <div style={{ overflowX: 'auto', padding: '0 16px 16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--dim)' }}>
                  <th style={{ padding: '6px 10px' }}>Customer</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }} title="Working capital needed on forward revenue, less limits held">Funding gap</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }} title="The part a bank won't lend under Tandon Method II — has to be structured">Beyond bank lending</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Cycle</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Blended cost</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }} title="Cash the three cycle levers would release">Cash in the cycle</th>
                  <th style={{ padding: '6px 10px' }}>Lead with</th>
                  <th style={{ padding: '6px 10px' }}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ a, s }) => (
                  <tr key={a.id} className="clkRow" style={{ borderTop: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => onOpen({ id: a.id })}>
                    <td style={{ padding: '8px 10px', fontWeight: 600, fontSize: 13 }}>
                      {a.name}
                      {a.companyId && (
                        <button className="lnk" style={{ marginLeft: 8, fontSize: 11, fontWeight: 400 }}
                          onClick={(e) => { e.stopPropagation(); navigate(`/customers/${a.companyId}`); }}>customer ›</button>
                      )}
                    </td>
                    <td className="mono" style={{ padding: '8px 10px', textAlign: 'right', color: s.gap > 0 ? 'var(--gold)' : 'var(--mut)' }}>{s.gap > 0 ? cr(s.gap) : 'covered'}</td>
                    <td className="mono" style={{ padding: '8px 10px', textAlign: 'right', color: s.wedge > 0.5 ? 'var(--red)' : 'var(--mut)' }}>{s.wedge > 0.5 ? cr(s.wedge) : '—'}</td>
                    <td className="mono" style={{ padding: '8px 10px', textAlign: 'right' }}>{days(s.ccc)}</td>
                    <td className="mono" style={{ padding: '8px 10px', textAlign: 'right', color: s.cof !== null && s.cof > 13 ? 'var(--red)' : undefined }}>{pct(s.cof)}</td>
                    <td className="mono" style={{ padding: '8px 10px', textAlign: 'right' }}>{cr(s.release)}</td>
                    <td style={{ padding: '8px 10px', fontSize: 12, maxWidth: 260 }}>
                      {s.top ? <><span style={{ color: SEV_COL[s.top.sev] }}>●</span> {s.top.head}</> : '—'}
                      {s.nSig > 1 && <span style={{ color: 'var(--dim)' }}> +{s.nSig - 1}</span>}
                    </td>
                    <td style={{ padding: '8px 10px', fontSize: 12, color: 'var(--mut)' }}>{fmtD(a.updatedAt || a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : !analysesQ.isPending && (
        <div className="empty">No diagnostics yet. Pick a customer above — or see one with example figures first.</div>
      )}
    </>
  );
};

export const DiagnosticEditor: FC<{ id?: string; companyId?: string; demo?: boolean; onBack: () => void }> = ({ id, companyId, demo, onBack }) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const analysesQ = useCreditAnalyses();
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const create = useSaveCreditAnalysis();
  const update = useUpdateCreditAnalysis();
  const remove = useDeleteCreditAnalysis();

  const saved = id ? (analysesQ.data ?? []).filter(isDiag).find((a) => a.id === id) : undefined;
  const [recId, setRecId] = useState(saved?.id);
  const [cid, setCid] = useState(saved?.companyId ?? companyId ?? '');
  const [f, setF] = useState<DgFigures>(saved ? { ...BLANK, ...saved.parsedData.f } : demo ? DEMO : BLANK);
  const [isDemo, setIsDemo] = useState(!!demo && !saved);
  const [dirty, setDirty] = useState(false);
  const [src, setSrc] = useState<DiagData['src']>(saved?.parsedData.src);
  const [reading, setReading] = useState(false);
  const [readErr, setReadErr] = useState('');
  const [read, setRead] = useState<{ lines: string[]; result: ReadResult; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const r: Diagnosis | null = useMemo(() => analyse(f), [f]);
  const canEdit = !saved || isAdmin || saved.createdById === currentUser?.id;
  const workableDeals = (dealsQ.data ?? []).filter((d) => isAdmin || d.assignedToId === currentUser?.id);
  const companies = (companiesQ.data ?? []).filter((c) => workableDeals.some((d) => d.companyId === c.id) || c.id === cid)
    .sort((a, b) => a.name.localeCompare(b.name));
  const company = companiesQ.data?.find((c) => c.id === cid);
  const bookSanc = (appsQ.data ?? []).filter((a) => a.companyId === cid && a.sanctionedAmount)
    .reduce((s, a) => s + Number(a.sanctionedAmount) / 1e7, 0);
  const priorRead = (analysesQ.data ?? []).filter((a) => a.companyId === cid && !isDiag(a))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] as ApiCreditAnalysis<ParsedReport> | undefined;

  const set = (k: keyof DgFigures, v: string | boolean) => { setF((p) => ({ ...p, [k]: v })); setDirty(true); setIsDemo(false); };
  const apply = (res: ReadResult) => {
    setF((p) => ({ ...p, ...Object.fromEntries((UNIT_FIELDS).map((k) => [k, ''])), ...res.vals }));
    setDirty(true); setIsDemo(false);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReadErr(''); setReading(true);
    try {
      const out = await readStatements(file);
      if (out.result.meta.found.length < 3) throw new Error('Couldn’t find the statement line items in that file — is it the Balance Sheet and P&L? Enter the figures by hand.');
      setRead({ ...out, name: file.name }); apply(out.result);
      setSrc({ kind: 'file', name: file.name, at: new Date().toISOString().slice(0, 10) });
    } catch (e) {
      setReadErr(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const reunit = (u: Unit) => { if (!read) return; const res = extractFigures(read.lines, u); setRead({ ...read, result: res }); apply(res); };

  const fillFromRead = () => {
    const d = priorRead?.parsedData;
    if (!d) return;
    const map: [DgNumField, number | undefined][] = [['rev', d.revenue], ['ebitda', d.ebitda], ['finCost', d.financeCost], ['ar', d.receivables],
      ['inv', d.inventory], ['ap', d.payables], ['stDebt', d.stDebt], ['ltDebt', d.ltDebt], ['netWorth', d.netWorth], ['cash', d.cash]];
    const got = map.filter(([, v]) => typeof v === 'number' && isFinite(v));
    setF((p) => ({ ...p, ...Object.fromEntries(got.map(([k, v]) => [k, String(Math.round((v as number) * 100) / 100)])) }));
    setDirty(true); setIsDemo(false);
    setSrc({ kind: 'read', name: priorRead.name, at: priorRead.createdAt.slice(0, 10) });
    showToast(`Filled ${got.length} figures from the credit report read — add the prior year, COGS and fixed assets`);
  };

  const save = () => {
    if (isDemo) return showToast('These are example figures — clear them or enter the customer’s figures first');
    if (!company) return showToast('Choose which customer this diagnostic is for');
    if (!r) return showToast('Enter revenue first — there is nothing to save yet');
    const deal = workableDeals.filter((d) => d.companyId === company.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      ?? (saved?.dealId ? { id: saved.dealId } : undefined);
    if (!deal) return showToast('You don’t hold a deal on this customer');
    const other = !recId ? (analysesQ.data ?? []).filter(isDiag).find((a) => a.companyId === company.id) : undefined;
    if (other && !window.confirm(`Replace the saved diagnostic for ${company.name} with these figures?`)) return;
    const body = {
      name: company.name, dealId: deal.id,
      parsedData: { kind: 'diag', f, src: src ?? { kind: 'manual' } } satisfies DiagData,
      computed: summarise(f), insights: r.sig, badCount: r.sig.filter((s) => s.sev === 3).length, warnCount: r.sig.filter((s) => s.sev === 2).length,
    };
    const done = { onSuccess: (a: ApiCreditAnalysis) => { setRecId(a.id); setDirty(false); showToast(`Diagnostic saved for ${company.name}`); } };
    const target = recId ?? other?.id;
    if (target) update.mutate({ id: target, a: body }, done); else create.mutate(body, done);
  };

  const copy = async () => {
    if (!r) return;
    const text = [`Financing diagnostic — ${company?.name ?? 'example'}`,
      `Working capital needed (forward): ${cr(r.wcFwd)} · bank will lend (MPBF): ${cr(r.mpbf)} · sanctioned: ${cr(r.sanctioned)}`,
      `Funding gap: ${cr(r.gapFwd)}${r.wedge > 0.5 ? ` · beyond bank lending: ${cr(r.wedge)}` : ''}`,
      `Cycle: ${days(r.dso)} receivables + ${days(r.dio)} stock − ${days(r.dpo)} payables = ${days(r.ccc)}`, '',
      ...r.sig.map((s) => `• ${s.head} — ${s.body} (${s.prod.join(', ')})`)].join('\n');
    try { await navigator.clipboard.writeText(text); showToast('Summary copied'); } catch { showToast('Copy failed'); }
  };

  const busy = create.isPending || update.isPending || remove.isPending;
  const state = isDemo ? 'Example figures' : dirty ? (recId ? 'Unsaved changes' : 'Not saved yet') : recId ? `Saved ${(saved?.updatedAt ?? '').slice(0, 10)}` : 'Not saved yet';

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12, flexWrap: 'wrap' }}>
        <button className="btn gh" onClick={() => { if (!dirty || window.confirm('Leave without saving?')) onBack(); }}>‹ All diagnostics</button>
        <select value={cid} disabled={!!recId} onChange={(e) => { setCid(e.target.value); setDirty(true); }} style={{ fontSize: 13, fontWeight: 600, minWidth: 220 }} aria-label="Customer">
          <option value="">Choose the customer…</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {company && <button className="lnk" style={{ fontSize: 12 }} onClick={() => navigate(`/customers/${company.id}`)}>open customer ›</button>}
        <span style={{ fontSize: 12, color: dirty || isDemo ? 'var(--amber)' : 'var(--dim)' }}>{state}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 7 }}>
          {r && <button className="btn gh" onClick={copy}>Copy summary</button>}
          {recId && canEdit && (
            <button className="btn gh" style={{ color: 'var(--red)' }} disabled={busy}
              onClick={() => { if (window.confirm('Delete this diagnostic?')) remove.mutate(recId, { onSuccess: onBack }); }}>Delete</button>
          )}
          {canEdit && <button className="btn pri" disabled={busy || isDemo} onClick={save}>Save</button>}
        </span>
      </div>

      <div className="dgGrid">
        <div>
          <Panel>
            <div style={{ padding: 14 }}>
              <input ref={fileRef} type="file" accept=".pdf,.xlsx,.xlsm,.docx,.txt,.csv" style={{ display: 'none' }} onChange={(e) => onFile(e.target.files?.[0])} />
              <button
                className="dgDrop" disabled={reading || !canEdit} onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
              >
                <b>{reading ? 'Reading the statements…' : 'Upload the audited financials'}</b>
                <span>PDF, Excel or Word — Balance Sheet and P&amp;L, both years. Every figure lands below to check. Scanned PDFs can’t be read; type those in.</span>
              </button>
              {readErr && <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{readErr}</div>}
              {read && (
                <div style={{ fontSize: 12, marginTop: 9, lineHeight: 1.6 }}>
                  <b>{read.name}</b> — found {read.result.meta.found.length} figures.{' '}
                  Read as{' '}
                  <select value={read.result.meta.unit} onChange={(e) => reunit(e.target.value as Unit)} style={{ fontSize: 12 }} aria-label="Units">
                    {UNITS.map((u) => <option key={u} value={u}>{u === 'rupees' ? 'rupees' : `₹ ${u}s`}</option>)}
                  </select>
                  {read.result.meta.unitsAssumed && <span style={{ color: 'var(--amber)' }}> — the statement didn’t say; check this</span>}.
                  {read.result.meta.missing.length > 0 && <div style={{ color: 'var(--dim)' }}>Not found: {read.result.meta.missing.join(', ')}.</div>}
                </div>
              )}
              {!read && priorRead && canEdit && (
                <div style={{ fontSize: 12, marginTop: 9, color: 'var(--mut)' }}>
                  Credit report read on file ({priorRead.createdAt.slice(0, 10)}) —{' '}
                  <button className="lnk" onClick={fillFromRead}>fill from it</button>
                </div>
              )}
              {src && !read && <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 6 }}>
                Figures from {src.kind === 'file' ? `${src.name}` : src.kind === 'read' ? `the credit report read (${src.at})` : 'manual entry'}.
              </div>}
            </div>
          </Panel>

          <fieldset disabled={!canEdit} style={{ border: 'none', padding: 0, margin: 0 }}>
            {DG_FIELDS.map((g) => (
              <Panel key={g.title} title={g.title}>
                <div className="dgFields">
                  {g.fields.map(([k, label, eg]) => (
                    <label key={k} className="dgF">
                      <span>{label}</span>
                      <input value={f[k]} inputMode="decimal" placeholder={`e.g. ${eg}`} onChange={(e) => set(k, e.target.value)} />
                    </label>
                  ))}
                  {g.title.startsWith('What the books') && bookSanc > 0 && (
                    <div className="dgHint">
                      Your book shows {cr(bookSanc)} sanctioned on this customer’s lender files —{' '}
                      <button type="button" className="lnk" onClick={() => set('sanctioned', String(Math.round(bookSanc * 100) / 100))}>use it</button> if those are the working capital limits.
                    </div>
                  )}
                  {g.title === 'Fixed assets' && (
                    <label className="dgF"><span>Charge registered on the new assets?</span>
                      <select value={f.newCharge} onChange={(e) => set('newCharge', e.target.value)}>
                        <option value="no">No</option><option value="yes">Yes</option>
                      </select>
                    </label>
                  )}
                  {g.title.startsWith('What the books') && (
                    <div className="dgHint" style={{ display: 'flex', gap: 14 }}>
                      <label><input type="checkbox" checked={f.imports} onChange={(e) => set('imports', e.target.checked)} /> Imports</label>
                      <label><input type="checkbox" checked={f.exports} onChange={(e) => set('exports', e.target.checked)} /> Exports</label>
                    </div>
                  )}
                </div>
              </Panel>
            ))}
          </fieldset>
          <div style={{ fontSize: 11, color: 'var(--dim)', margin: '4px 2px 14px' }}>All figures in ₹ crore. Blank COGS is taken as 72% of revenue.</div>
        </div>

        <div className="dgOut">
          {!r ? (
            <div className="empty">Enter revenue to see the diagnostic.</div>
          ) : <DiagnosisView r={r} sanctionedAssumed={!f.sanctioned.trim()} />}
        </div>
      </div>
    </>
  );
};

const UNIT_FIELDS: DgNumField[] = ['rev', 'revPrior', 'cogs', 'cogsPrior', 'ebitda', 'finCost', 'ar', 'arPrior', 'inv', 'invPrior', 'ap', 'apPrior',
  'stDebt', 'ltDebt', 'stDebtPrior', 'ltDebtPrior', 'netWorth', 'cash', 'cwip'];

const Big: FC<{ k: string; v: string; sub?: string; c?: string }> = ({ k, v, sub, c }) => (
  <div className="panel" style={{ padding: '11px 13px', flex: '1 1 140px', minWidth: 0 }}>
    <div style={{ fontSize: 11, color: 'var(--dim)' }}>{k}</div>
    <div className="mono" style={{ fontSize: 18, fontWeight: 600, marginTop: 2, color: c }}>{v}</div>
    {sub && <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>{sub}</div>}
  </div>
);

const DiagnosisView: FC<{ r: Diagnosis; sanctionedAssumed: boolean }> = ({ r, sanctionedAssumed }) => (
  <>
    <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 12 }}>
      <Big k="Working capital needed" v={cr(r.wcFwd)} sub={`on ${cr(r.fwdRev, 0)} forward revenue${r.gstAnnual ? ' (GST run-rate)' : ''}`} />
      <Big k="A bank will lend (MPBF)" v={cr(r.mpbf)} sub="Tandon Method II" />
      <Big k="Sanctioned today" v={cr(r.sanctioned)} sub={sanctionedAssumed ? 'taken as short-term borrowings — enter the limits' : undefined} />
      <Big k="Funding gap" v={r.gapFwd > 0 ? cr(r.gapFwd) : 'covered'} c={r.gapFwd > 0 ? 'var(--gold)' : 'var(--teal)'} sub={`${cr(r.gapNow)} on audited revenue`} />
      {r.wedge > 0.5 && <Big k="Beyond bank lending" v={cr(r.wedge)} c="var(--red)" sub="has to be structured" />}
    </div>

    <Panel title="The cycle being funded">
      <div style={{ padding: '0 16px 14px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr style={{ color: 'var(--dim)', fontSize: 11, textAlign: 'right' }}><th /><th style={{ padding: '4px 8px' }}>This year</th><th style={{ padding: '4px 8px' }}>Last year</th></tr></thead>
          <tbody>
            {([['Receivables', r.dso, r.dsoP], ['Inventory', r.dio, r.dioP], ['Less payables', r.dpo, r.dpoP]] as [string, number, number | null][]).map(([l, a, b]) => (
              <tr key={l} style={{ borderTop: '1px solid var(--line)' }}>
                <td style={{ padding: '5px 8px', color: 'var(--mut)' }}>{l}</td>
                <td className="mono" style={{ padding: '5px 8px', textAlign: 'right' }}>{days(a)}</td>
                <td className="mono" style={{ padding: '5px 8px', textAlign: 'right', color: 'var(--dim)' }}>{days(b)}</td>
              </tr>
            ))}
            <tr style={{ borderTop: '1px solid var(--line)', fontWeight: 600 }}>
              <td style={{ padding: '5px 8px' }}>Cash conversion cycle</td>
              <td className="mono" style={{ padding: '5px 8px', textAlign: 'right' }}>{days(r.ccc)}</td><td />
            </tr>
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--mut)', marginTop: 9 }}>
          <span>Blended cost <b className="mono">{pct(r.cof)}</b></span>
          <span>Interest cover <b className="mono">{r.coverage !== null ? `${r.coverage.toFixed(1)}x` : '—'}</b></span>
          <span>Debt / net worth <b className="mono">{r.leverage !== null ? `${r.leverage.toFixed(1)}x` : '—'}</b></span>
          <span>Current ratio <b className="mono">{r.currentRatio !== null ? r.currentRatio.toFixed(2) : '—'}</b></span>
        </div>
      </div>
    </Panel>

    <Panel title={`${r.sig.length} thing${r.sig.length === 1 ? '' : 's'} to sell into`}>
      <div style={{ padding: '0 16px 12px' }}>
        {r.sig.length ? r.sig.map((s) => (
          <div key={s.id} style={{ borderTop: '1px solid var(--line)', padding: '10px 0' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 9, border: `1px solid ${SEV_COL[s.sev]}`, color: SEV_COL[s.sev] }}>{SEV_LBL[s.sev]}</span>
              <span style={{ fontWeight: 600, fontSize: 13 }}>{s.head}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 4, lineHeight: 1.6 }}>{s.body}</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
              {s.prod.map((p) => <span key={p} className="chip" style={{ fontSize: 11 }}>{p}</span>)}
            </div>
          </div>
        )) : <div style={{ fontSize: 12, color: 'var(--mut)' }}>Nothing stands out on these figures.</div>}
      </div>
    </Panel>

    <Panel title={<>Cash already in the business <span style={{ fontWeight: 400, color: 'var(--dim)', fontSize: 12 }}>{cr(r.totalRelease)} from the cycle</span></>}>
      <div style={{ padding: '0 16px 14px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <tbody>
            {r.levers.map((l) => (
              <tr key={l.label} style={{ borderTop: '1px solid var(--line)' }}>
                <td style={{ padding: '6px 8px' }}>{l.label}</td>
                <td className="mono" style={{ padding: '6px 8px', color: 'var(--dim)' }}>{l.from} → {l.to}</td>
                <td className="mono" style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>{cr(l.amt)}{l.annual ? ' a year' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
    <div style={{ fontSize: 11, color: 'var(--dim)', lineHeight: 1.7, marginTop: 4 }}>
      Arithmetic on the figures above, not a credit decision. MPBF follows Tandon Committee Method II (75% of current
      assets less other current liabilities); forward revenue uses the GST run-rate when given, else last year’s growth.
    </div>
  </>
);
