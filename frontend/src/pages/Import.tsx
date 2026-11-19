import { useMemo, useRef, useState, type FC } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fmtA, fmtD, STAGES, PARKED } from '../types/pipeline';
import { CommonActions } from '../components/shared/CommonActions';
import { IconDownload } from '../components/icons/icon';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import { useCompanies, useLenders, useProducts, useUsers } from '../lib/queries';
import {
  useCommitImport, useDiscardImport, useImportBatch, useImportBatches, useImportRows, useResolveImportRow, useUploadWorkbook,
  type ApiImportCommit, type ApiImportRow, type ImportResolution,
} from '../lib/imports';

const ALL_STAGES = [...STAGES, ...PARKED];
const stageLabel = (s: string | null) => (s ? ALL_STAGES.find((x) => x.id === s.toLowerCase())?.name ?? s : '—');
const ROW_ST: Record<ApiImportRow['rowStatus'], [string, string]> = {
  READY: ['Ready', 'var(--teal)'], NEEDS_REVIEW: ['Check', 'var(--amb)'], ERROR: ['Can’t import', 'var(--red)'],
};

export const Import: FC = () => {
  const { currentUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const batchId = params.get('batch') ?? '';
  const header = (
    <div className="top">
      <div><h1>Import from Excel</h1><div className="subT">Customers and their lender files, from a workbook</div></div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}><CommonActions /></div>
    </div>
  );
  if (currentUser?.role !== 'ADMIN') {
    return <>{header}<div className="body"><div className="empty">Only an admin can import data.</div></div></>;
  }
  return (
    <>
      {header}
      <div className="body">
        {batchId
          ? <BatchReview batchId={batchId} onDone={() => setParams({})} />
          : <UploadAndHistory onOpen={(id) => setParams({ batch: id })} />}
      </div>
    </>
  );
};

const UploadAndHistory: FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const upload = useUploadWorkbook();
  const batchesQ = useImportBatches();
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    upload.mutate(file, { onSuccess: (b) => onOpen(b.id) });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 960 }}>
      <div className="panel">
        <div style={{ padding: 18 }}>
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 3 }}>Upload a workbook</div>
          <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 12, maxWidth: 640, lineHeight: 1.7 }}>
            One row per customer × lender. Columns are matched by name (company, lender, product, status, amounts, dates,
            assigned to). Nothing is saved until you review the rows and press Import — existing customers, lenders and
            products are matched, not duplicated.
          </div>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} />
          <button className="btn pri" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
            <IconDownload />{upload.isPending ? 'Reading…' : 'Choose .xlsx file'}
          </button>
        </div>
      </div>

      <div className="panel">
        <h3>Earlier imports</h3>
        {batchesQ.isError ? (
          <div className="empty" style={{ color: 'var(--red)' }}>Couldn't load imports: {errorMessage(batchesQ.error)}</div>
        ) : batchesQ.isPending ? <div className="empty">Loading…</div> : batchesQ.data.length ? (
          <div className="tw" style={{ maxHeight: 'none', border: 'none', borderRadius: 0 }}>
            <table style={{ minWidth: 640 }}>
              <thead><tr><th>File</th><th>Uploaded</th><th>Status</th><th style={{ textAlign: 'right' }}>Rows</th><th style={{ textAlign: 'right' }}>Created</th><th /></tr></thead>
              <tbody>
                {[...batchesQ.data].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontWeight: 500 }}>{b.sourceFilename}</td>
                    <td>{fmtD(b.createdAt)}</td>
                    <td style={{ color: b.status === 'PENDING_REVIEW' ? 'var(--amb)' : b.status === 'COMMITTED' ? 'var(--teal)' : 'var(--dim)' }}>
                      {b.status === 'PENDING_REVIEW' ? 'Waiting for review' : b.status === 'COMMITTED' ? `Imported ${fmtD(b.committedAt)}` : 'Discarded'}
                    </td>
                    <td className="mono" style={{ textAlign: 'right' }}>{b.totalRows}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>{b.status === 'COMMITTED' ? b.createdRows : '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      {b.status === 'PENDING_REVIEW' && <button className="btn gh" style={{ fontSize: 11 }} onClick={() => onOpen(b.id)}>Continue review</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">No imports yet.</div>}
      </div>
    </div>
  );
};

const BatchReview: FC<{ batchId: string; onDone: () => void }> = ({ batchId, onDone }) => {
  const navigate = useNavigate();
  const batchQ = useImportBatch(batchId);
  const rowsQ = useImportRows(batchId);
  const commit = useCommitImport();
  const discard = useDiscardImport();
  const [filter, setFilter] = useState<'all' | ApiImportRow['rowStatus']>('all');
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [result, setResult] = useState<ApiImportCommit | null>(null);

  const rows = useMemo(() => rowsQ.data ?? [], [rowsQ.data]);
  const count = (s: ApiImportRow['rowStatus']) => rows.filter((r) => r.rowStatus === s).length;
  const shown = filter === 'all' ? rows : rows.filter((r) => r.rowStatus === filter);

  if (batchQ.isError || rowsQ.isError) {
    return <div className="empty" style={{ color: 'var(--red)' }}>Couldn't load this import: {errorMessage(batchQ.error ?? rowsQ.error)}</div>;
  }
  if (batchQ.isPending || rowsQ.isPending) return <div className="empty">Loading rows…</div>;
  const batch = batchQ.data;

  if (result) {
    return (
      <div className="panel" style={{ maxWidth: 720 }}>
        <h3>Imported {batch.sourceFilename}</h3>
        <div style={{ padding: '0 18px 16px' }}>
          <div className="covLine" style={{ boxShadow: 'none' }}>
            {([['Customers', result.companiesCreated], ['Deals', result.dealsCreated], ['Lender files', result.applicationsCreated],
              ['New lenders', result.lendersCreated], ['New products', result.productsCreated], ['New leads', result.leadsCreated], ['Skipped', result.rowsSkipped]] as [string, number][])
              .map(([l, v]) => <span key={l}><b className="mono">{v}</b>{l}</span>)}
          </div>
          {result.skipped.length > 0 && (
            <div style={{ marginTop: 12, fontSize: 12 }}>
              <div className="lbl" style={{ marginBottom: 4 }}>Skipped rows</div>
              {result.skipped.map((s) => <div key={s.rowId} style={{ color: 'var(--mut)' }}>{s.sheetName} row {s.rowNumber} — {s.reason}</div>)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn pri" onClick={() => navigate('/customers')}>Go to customers</button>
            <button className="btn gh" onClick={onDone}>Back to imports</button>
          </div>
        </div>
      </div>
    );
  }

  const pending = batch.status === 'PENDING_REVIEW';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn gh" onClick={onDone}>‹ All imports</button>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{batch.sourceFilename}</div>
        <span style={{ fontSize: 12, color: 'var(--mut)' }}>{rows.length} rows · {count('READY')} ready · {count('NEEDS_REVIEW')} to check · {count('ERROR')} can’t import</span>
        {pending && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button
              className="btn gh" style={{ color: 'var(--red)' }} disabled={discard.isPending || commit.isPending}
              onClick={() => { if (window.confirm('Discard this import? Nothing from it will be saved.')) discard.mutate(batchId, { onSuccess: onDone }); }}
            >
              Discard
            </button>
            <button
              className="btn pri" disabled={commit.isPending || discard.isPending}
              title="Rows marked Check are imported with the best guess shown; rows that can’t be imported are skipped"
              onClick={() => commit.mutate(batchId, { onSuccess: setResult })}
            >
              {commit.isPending ? 'Importing…' : `Import ${rows.filter((r) => r.rowStatus !== 'ERROR' && !r.resolution?.skip).length} rows`}
            </button>
          </span>
        )}
      </div>
      {!pending && <div className="empty">This import was {batch.status === 'COMMITTED' ? 'already imported' : 'discarded'}.</div>}
      {pending && !rows.length && (
        <div className="empty">
          No rows found. The importer needs a header row with at least a <b>Company</b> (or Customer / Name) column,
          plus any of Lender, Product, Status, Logged Amt, Sanctioned Amt, Login Date, Assigned To.
        </div>
      )}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {([['all', 'All', rows.length], ['NEEDS_REVIEW', 'To check', count('NEEDS_REVIEW')], ['ERROR', 'Can’t import', count('ERROR')], ['READY', 'Ready', count('READY')]] as const)
          .map(([k, l, n]) => (
            <button key={k} className={`fchip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{l}<b className="mono">{n}</b></button>
          ))}
      </div>

      <div className="tw" style={{ maxHeight: 'none' }}>
        <table style={{ minWidth: 1000 }}>
          <thead>
            <tr>
              <th>Row</th><th>Customer</th><th>Lender</th><th>Product</th><th>Stage</th>
              <th style={{ textAlign: 'right' }}>Logged</th><th style={{ textAlign: 'right' }}>Sanctioned</th><th>Status</th><th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const [lab, col] = ROW_ST[r.rowStatus];
              const open = openRow === r.id;
              return (
                <RowLines key={r.id} row={r} open={open} pending={pending} lab={lab} col={col}
                  onToggle={() => setOpenRow(open ? null : r.id)} batchId={batchId} />
              );
            })}
            {!shown.length && <tr><td colSpan={9}><div className="empty">Nothing here.</div></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const matched = (raw: string | null, name: string | null, id: string | null) => (
  <span>
    {name || raw || '—'}
    {raw && !id && <span style={{ marginLeft: 5, fontSize: 10, color: 'var(--teal)' }}>new</span>}
    {raw && id && name && raw.trim().toLowerCase() !== name.trim().toLowerCase() && (
      <span style={{ display: 'block', fontSize: 10, color: 'var(--dim)' }}>sheet: {raw}</span>
    )}
  </span>
);

const Chosen: FC<{ name: string | undefined; raw: string | null }> = ({ name, raw }) => (
  <span>
    {name}<span style={{ marginLeft: 5, fontSize: 10, color: 'var(--gold)' }}>set</span>
    {raw && <span style={{ display: 'block', fontSize: 10, color: 'var(--dim)' }}>sheet: {raw}</span>}
  </span>
);

const RowLines: FC<{
  row: ApiImportRow; open: boolean; pending: boolean; lab: string; col: string; batchId: string; onToggle: () => void;
}> = ({ row: r, open, pending, lab, col, batchId, onToggle }) => {
  const companiesQ = useCompanies();
  const lendersQ = useLenders();
  const productsQ = useProducts();
  const res = r.resolution;
  const skipped = !!res?.skip;
  return (
  <>
    <tr style={skipped ? { opacity: 0.5 } : undefined}>
      <td className="mono" style={{ fontSize: 11, color: 'var(--dim)' }}>{r.sheetName} {r.rowNumber}</td>
      <td style={{ fontWeight: 500 }}>
        {res?.companyId ? <Chosen name={companiesQ.data?.find((c) => c.id === res.companyId)?.name} raw={r.companyNameRaw} />
          : matched(r.companyNameRaw, r.matchedCompanyName, r.matchedCompanyId)}
      </td>
      <td>
        {res?.lenderId ? <Chosen name={lendersQ.data?.find((l) => l.id === res.lenderId)?.name} raw={r.lenderRaw} />
          : matched(r.lenderRaw, r.matchedLenderName, r.matchedLenderId)}
      </td>
      <td>
        {res?.productId ? <Chosen name={productsQ.data?.find((p) => p.id === res.productId)?.name} raw={r.productRaw} />
          : matched(r.productRaw, r.matchedProductName, r.matchedProductId)}
      </td>
      <td>
        {res?.mappedStatus ? <Chosen name={stageLabel(res.mappedStatus)} raw={r.statusRaw} /> : <>
          {stageLabel(r.mappedStatus)}
          {r.statusRaw && <span style={{ display: 'block', fontSize: 10, color: 'var(--dim)' }}>sheet: {r.statusRaw}</span>}
        </>}
      </td>
      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(r.loggedAmount)}</td>
      <td className="mono" style={{ textAlign: 'right' }}>{fmtA(r.sanctionedAmount)}</td>
      <td style={{ maxWidth: 260, whiteSpace: 'normal' }}>
        {skipped ? <span style={{ color: 'var(--dim)', fontSize: 12, fontWeight: 600 }}>Skipped</span> : <>
          <span style={{ color: col, fontSize: 12, fontWeight: 600 }}>{lab}</span>
          {!res && (r.issues ?? []).map((i) => <span key={i.code} style={{ display: 'block', fontSize: 10, color: 'var(--mut)' }}>{i.message}</span>)}
          {res && <span style={{ display: 'block', fontSize: 10, color: 'var(--mut)' }}>Checked by you</span>}
        </>}
      </td>
      <td style={{ textAlign: 'right' }}>
        {pending && <button className="btn gh" style={{ fontSize: 11 }} onClick={onToggle}>{open ? 'Close' : 'Fix'}</button>}
      </td>
    </tr>
    {open && pending && (
      <tr><td colSpan={9} style={{ background: 'var(--wash, transparent)' }}><RowFixer row={r} batchId={batchId} onDone={onToggle} /></td></tr>
    )}
  </>
  );
};

const RowFixer: FC<{ row: ApiImportRow; batchId: string; onDone: () => void }> = ({ row: r, batchId, onDone }) => {
  const companiesQ = useCompanies();
  const lendersQ = useLenders();
  const productsQ = useProducts();
  const usersQ = useUsers(true);
  const resolve = useResolveImportRow(batchId);
  const [f, setF] = useState({
    companyId: r.resolution?.companyId ?? r.matchedCompanyId ?? '', lenderId: r.resolution?.lenderId ?? r.matchedLenderId ?? '',
    productId: r.resolution?.productId ?? r.matchedProductId ?? '', mappedStatus: r.resolution?.mappedStatus ?? r.mappedStatus ?? '',
    assignedUserId: r.resolution?.assignedUserId ?? r.matchedAssignedUserId ?? '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const save = (skip: boolean) => {
    const differs = (v: string, guess: string | null) => (v && v !== (guess ?? '') ? v : null);
    const res: ImportResolution = skip ? { skip: true } : {
      companyId: differs(f.companyId, r.matchedCompanyId), lenderId: differs(f.lenderId, r.matchedLenderId),
      productId: differs(f.productId, r.matchedProductId), mappedStatus: differs(f.mappedStatus, r.mappedStatus),
      assignedUserId: differs(f.assignedUserId, r.matchedAssignedUserId),
    };
    if (!skip && !Object.values(res).some(Boolean)) { onDone(); return; }
    resolve.mutate({ rowId: r.id, resolution: res }, { onSuccess: onDone });
  };

  const sel = (label: string, k: keyof typeof f, blank: string, opts: { id: string; name: string }[]) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 170 }}>
      <span className="lbl">{label}</span>
      <select value={f[k]} onChange={set(k)} style={{ fontSize: 12 }}>
        <option value="">{blank}</option>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );

  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap', padding: '8px 4px' }}>
      {sel('Customer', 'companyId', r.companyNameRaw ? `New: ${r.companyNameRaw}` : 'Pick a customer',
        (companiesQ.data ?? []).map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)))}
      {sel('Lender', 'lenderId', r.lenderRaw ? `New: ${r.lenderRaw}` : 'No lender',
        (lendersQ.data ?? []).map((l) => ({ id: l.id, name: l.name })).sort((a, b) => a.name.localeCompare(b.name)))}
      {sel('Product', 'productId', r.productRaw ? `New: ${r.productRaw}` : 'Deal default',
        (productsQ.data ?? []).filter((p) => p.isActive !== false).map((p) => ({ id: p.id, name: p.name })))}
      {sel('Stage', 'mappedStatus', 'Default (Meeting Pending)', ALL_STAGES.map((s) => ({ id: s.id.toUpperCase(), name: s.name })))}
      {sel('Assigned to', 'assignedUserId', 'Unassigned',
        (usersQ.data ?? []).filter((u) => u.isActive !== false).map((u) => ({ id: u.id, name: u.name })))}
      <span style={{ display: 'flex', gap: 6 }}>
        <button className="btn pri" style={{ fontSize: 11 }} disabled={resolve.isPending} onClick={() => save(false)}>Save</button>
        <button className="btn gh" style={{ fontSize: 11, color: 'var(--red)' }} disabled={resolve.isPending} onClick={() => save(true)}>Skip this row</button>
      </span>
    </div>
  );
};

export default Import;
