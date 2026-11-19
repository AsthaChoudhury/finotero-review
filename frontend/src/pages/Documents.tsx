import { useMemo, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { DocChips } from '../components/shared/DocChips';
import { IconChevR, IconChevD, IconWhatsapp, IconMail, IconCheck, IconSpark, IconDownload } from '../components/icons/icon';
import { SourcesBar, defaultSources, useSources } from '../components/shared/SourcesBar';
import { ReadNewFiles } from '../components/shared/ReadNewFiles';
import { DOC_STATES, fmtD } from '../types/pipeline';
import { downloadCsv, toCsv } from '../lib/csv';
import { CommonActions } from '../components/shared/CommonActions';
import { CustomerComposer } from '../components/shared/Composers';
import { errorMessage } from '../lib/api';
import {
  docProgress, useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals,
  type ApiCompany, type ApiCompanyDocument,
} from '../lib/queries';
import { useSetCompanyDocumentStatus } from '../lib/mutations';

export const Documents: FC = () => {
  const navigate = useNavigate();
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const checklistQ = useChecklistItems();
  const docsQ = useAllCompanyDocuments();
  const setDocStatus = useSetCompanyDocumentStatus();

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [chase, setChase] = useState<{ companyId: string; channel: 'whatsapp' | 'email' } | null>(null);
  const anySrc = useSources().some((s) => s.connected);

  const rows = useMemo(() => {
    const checklist = checklistQ.data ?? [];
    const docsByCompany = new Map<string, ApiCompanyDocument[]>();
    (docsQ.data ?? []).forEach((d) => {
      const list = docsByCompany.get(d.companyId) ?? [];
      list.push(d);
      docsByCompany.set(d.companyId, list);
    });
    return (companiesQ.data ?? []).map((c) => {
      const p = docProgress(c.entityType, checklist, docsByCompany.get(c.id) ?? [], (appsQ.data ?? []).filter((a) => a.companyId === c.id));
      const cDeals = (dealsQ.data ?? []).filter((d) => d.companyId === c.id);
      const dealIds = new Set(cDeals.map((d) => d.id));
      const driveLink = cDeals.find((d) => d.driveFolderUrl)?.driveFolderUrl ?? null;
      const lenders = [...new Set(
        (appsQ.data ?? []).filter((a) => dealIds.has(a.dealId)).map((a) => a.lenderName).filter((l): l is string => !!l),
      )];
      return { c, ...p, lenders, driveLink, fullyDocumented: p.need.length > 0 && p.inHand.length === p.need.length };
    }).filter((r) => r.need.length > 0 && (!r.fullyDocumented || r.query.length));
  }, [companiesQ.data, dealsQ.data, appsQ.data, checklistQ.data, docsQ.data]);

  const downloadAll = () => {
    const stateName = (st: string) => (DOC_STATES.find((z) => z.id === st) || DOC_STATES[0]).n;
    const lines = rows.flatMap((r) => r.names.map((n) => {
      const rec = r.records[n];
      return [r.c.name, n, stateName(rec?.st || 'pending'), rec?.src || '', rec?.at ? fmtD(rec.at) : '', rec?.link || ''];
    }));
    downloadCsv(`document-chase-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(['Customer', 'Document', 'Status', 'Source', 'Updated', 'File link'], lines));
  };

  const totNeed = rows.reduce((s, r) => s + r.need.length, 0);
  const totIn = rows.reduce((s, r) => s + r.inHand.length, 0);
  const totOut = rows.reduce((s, r) => s + r.pending.length + r.query.length, 0);
  const totQ = rows.reduce((s, r) => s + r.query.length, 0);

  const setStatus = (c: ApiCompany, docName: string, status: string) => {
    const item = (checklistQ.data ?? []).find((i) => i.entityType === c.entityType && i.docName === docName);
    if (!item) return;
    const existing = docsQ.data?.find((d) => d.companyId === c.id && d.checklistItemId === item.id);
    if (existing?.status === status) return;
    setDocStatus.mutate({ companyId: c.id, checklistItemId: item.id, status, existing });
  };

  const header = (
    <div className="top">
      <div><h1>Documents</h1><div className="subT">Every customer still owing something, in one queue</div></div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
        <CommonActions />
      </div>
    </div>
  );

  const queries = [companiesQ, dealsQ, appsQ, checklistQ, docsQ];
  const failed = queries.find((q) => q.isError);
  if (failed) {
    return (
      <>
        {header}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load documents: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header}<div className="body"><div className="empty">Loading documents…</div></div></>;
  }

  const noChecklist = (checklistQ.data ?? []).length === 0;

  return (
    <>
      {chase && <CustomerComposer companyId={chase.companyId} kind="docs" channel={chase.channel} onClose={() => setChase(null)} />}
      {header}
      <div className="body">
        <div className="docSum">
          <div><div className="lbl">Files chasing documents</div><div className="n mono">{rows.length}</div></div>
          <div><div className="lbl">Outstanding</div><div className="n mono" style={{ color: 'var(--amber)' }}>{totOut}</div></div>
          <div><div className="lbl">Queried by lender</div><div className="n mono" style={{ color: totQ ? 'var(--red)' : 'var(--dim)' }}>{totQ}</div></div>
          <div><div className="lbl">In hand</div><div className="n mono" style={{ color: 'var(--gold)' }}>{totIn}{totNeed ? ` / ${totNeed}` : ''}</div></div>
          <div className="docSumActions" style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="legend">
              {DOC_STATES.map((s) => <span key={s.id}><i style={{ background: s.c }} />{s.n}</span>)}
            </span>
            <ReadNewFiles />
            <button className="btn" onClick={downloadAll} disabled={!rows.length} title="Every outstanding customer's document list as a spreadsheet"><IconDownload />Download all</button>
          </div>
        </div>
        {!anySrc && (
          <div className="docHint" style={{ marginTop: 11 }}>
            <IconSpark />
            <div style={{ flex: 1 }}>
              Nothing is connected yet, so every status here was set by hand. Connect Drive, WhatsApp or email
              below and documents start filing themselves.
            </div>
            <button className="btn" onClick={() => navigate('/settings')}>Connect Drive</button>
          </div>
        )}

        <div style={{ marginTop: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {noChecklist ? (
            <div className="panel"><div className="empty">No document checklist is set up yet. An admin can add one in Settings.</div></div>
          ) : rows.length ? rows.map(({ c, need, names, records, inHand, pending, query, lenders, driveLink }) => {
            const open = !!expanded[c.id];
            const pct = need.length ? Math.round((inHand.length / need.length) * 100) : 0;
            return (
              <div className="docRow" key={c.id}>
                <div className="docHead" onClick={() => setExpanded((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}>
                  <span style={{ color: 'var(--dim)' }}>{open ? <IconChevD /> : <IconChevR />}</span>
                  <span className="docWho">
                    <button className="heroLink" style={{ fontSize: 13 }} title={c.name} onClick={(e) => { e.stopPropagation(); navigate(`/customers/${c.id}`); }}>{c.name}</button>
                    <span style={{ display: 'flex', gap: 4, flex: 'none' }}>
                      {lenders.slice(0, 3).map((l) => <span key={l} className="chip" style={{ fontSize: 10 }}>{l}</span>)}
                    </span>
                  </span>
                  <span className="progWrap" title={`${inHand.length} of ${need.length} in hand`}>
                    <span className="progBar"><i style={{ width: `${pct}%`, background: pct === 100 ? 'var(--gold)' : 'var(--teal)' }} /></span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--dim)' }}>{pct}%</span>
                  </span>
                  <span className="docCounts">
                    {pending.length + query.length === 0
                      ? <span className="mono" style={{ fontSize: 11, color: 'var(--teal)' }}>✓ fully documented</span>
                      : <span className="mono" style={{ fontSize: 12, color: 'var(--amber)' }}>{pending.length + query.length} outstanding</span>}
                    {query.length > 0 && <span className="mono" style={{ fontSize: 11, color: 'var(--red)' }}>{query.length} queried</span>}
                  </span>
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 3 }}>
                    <ReadNewFiles className="gearbtn" iconOnly />
                    <button className="gearbtn" title="Chase on WhatsApp" aria-label="Chase on WhatsApp" onClick={(e) => { e.stopPropagation(); setChase({ companyId: c.id, channel: 'whatsapp' }); }}><IconWhatsapp /></button>
                    <button className="gearbtn" title="Chase by email" aria-label="Chase by email" onClick={(e) => { e.stopPropagation(); setChase({ companyId: c.id, channel: 'email' }); }}><IconMail /></button>
                  </span>
                </div>
                {open && (
                  <div className="docBody">
                    <div style={{ paddingTop: 11 }}>
                      <DocChips need={names} records={records} driveLink={driveLink} listName={`${c.name} documents`} onSetStatus={(n, s) => setStatus(c, n, s)} />
                    </div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 11, alignItems: 'center', flexWrap: 'wrap' }}>
                      <ReadNewFiles className="btn gh" style={{ fontSize: 12, color: 'var(--teal)' }} />
                      <button className="btn gh" style={{ fontSize: 12, color: '#1E8E5A' }} onClick={() => setChase({ companyId: c.id, channel: 'whatsapp' })}><IconWhatsapp />Chase on WhatsApp</button>
                      <button className="btn gh" style={{ fontSize: 12 }} onClick={() => setChase({ companyId: c.id, channel: 'email' })}><IconMail />Chase by email</button>
                      <button className="btn gh" style={{ fontSize: 12 }} onClick={() => names.forEach((n) => setStatus(c, n, 'received'))}><IconCheck />Mark all received</button>
                      <span style={{ fontSize: 11, color: 'var(--dim)', marginLeft: 'auto' }}>documents are read automatically · click one to view it or correct its status</span>
                    </div>
                  </div>
                )}
              </div>
            );
          }) : (
            <div className="panel">
              <div style={{ padding: '34px 20px', textAlign: 'center' }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Every live file is fully documented</div>
                <div style={{ fontSize: 12, color: 'var(--dim)', marginTop: 6, maxWidth: 420, marginInline: 'auto', lineHeight: 1.6 }}>
                  Anything a customer still owes you will show up here the moment it is missing — with a chase button beside it.
                </div>
                <button className="btn" style={{ marginTop: 14 }} onClick={() => navigate('/customers')}>Go to customers</button>
              </div>
            </div>
          )}
          <div className="panel">
            <h3>Connected sources</h3>
            <div style={{ padding: '0 12px 12px' }}><SourcesBar sources={defaultSources} /></div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Documents;
