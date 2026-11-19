import { useMemo, useState, type FC, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { REM_WIN } from '../types/reminder';
import { ENTITY_TYPE_LABELS, type EntityType } from '../types/company';
import { SourcesBar, defaultSources } from '../components/shared/SourcesBar';
import { IconDownload, IconPlus, IconX } from '../components/icons/icon';
import { exportBookCsv } from '../lib/exportCsv';
import { showToast } from '../components/shared/Toast';
import { CommonActions } from '../components/shared/CommonActions';
import { useAuth } from '../context/AuthContext';
import { useBook } from '../lib/book';
import {
  useChecklistItems, useLenders, useProducts, useSettings, type ApiChecklistItem, type ApiProduct, type ApiSettings,
} from '../lib/queries';
import {
  useCreateLender, useDeleteChecklistItem, useDeleteLender, useSaveChecklistItem, useSaveProduct, useUpdateSettings,
} from '../lib/mutations';

const ENTITY_TYPES = Object.keys(ENTITY_TYPE_LABELS) as EntityType[];

export const Settings: FC = () => {
  const { currentUser, changePassword } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const navigate = useNavigate();
  const book = useBook();
  const productsQ = useProducts();
  const settingsQ = useSettings();

  return (
    <>
      <div className="top"><div><h1>Settings</h1><div className="subT">Workspace, master data and account</div></div>
        <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          <CommonActions />
        </div></div>
      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 960 }}>
          <AccountPanel name={currentUser?.fullName} isAdmin={isAdmin} changePassword={changePassword} />

          {isAdmin && (
            <div className="panel">
              <h3>Connected sources</h3>
              <div style={{ padding: '0 12px 12px' }}><SourcesBar sources={defaultSources} /></div>
            </div>
          )}

          {isAdmin && settingsQ.data && productsQ.data && (
            <WorkspacePanel key={settingsQ.data.updatedAt ?? 'defaults'} settings={settingsQ.data} products={productsQ.data} />
          )}

          <div className="panel">
            <h3>Your book</h3>
            <div style={{ padding: '0 18px 16px' }}>
              <div className="covLine" style={{ boxShadow: 'none' }}>
                {([
                  ['Customers', book.companies.length], ['Lender files', book.applications.length], ['Lenders', book.lenders.length],
                  ['Products', (productsQ.data ?? []).filter((p) => p.isActive !== false).length],
                  ['Documents tracked', Object.values(book.docsByCompany).reduce((s, r) => s + Object.keys(r).length, 0)],
                ] as [string, number][]).map(([l, v]) => <span key={l}><b className="mono">{book.ready ? v : '…'}</b>{l}</span>)}
              </div>
              <div style={{ display: 'flex', gap: 9, marginTop: 13, flexWrap: 'wrap' }}>
                <button
                  className="btn pri" disabled={!book.ready}
                  onClick={() => {
                    const n = exportBookCsv(book.companies, book.deals, book.applications, book.lenders, book.disbursements, book.docsByCompany);
                    showToast(`Exported ${n} row${n === 1 ? '' : 's'} to CSV`);
                  }}
                >
                  <IconDownload />Export to Excel
                </button>
                {isAdmin && <button className="btn" onClick={() => navigate('/import')}><IconPlus />Import from Excel</button>}
              </div>
              <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 9 }}>
                Export carries every column including mandate terms and document counts{isAdmin ? '' : ', for the files assigned to you'}.
              </div>
            </div>
          </div>

          {isAdmin && <ProductsPanel products={productsQ.data ?? []} />}
          {isAdmin && <LendersPanel />}
          {isAdmin && <ChecklistPanel />}

          <div className="panel">
            <h3>Keyboard</h3>
            <div style={{ padding: '0 18px 16px', fontSize: 12, color: 'var(--mut)', lineHeight: 1.9 }}>
              <b className="mono">⌘K</b> command palette &nbsp;·&nbsp; <b className="mono">⌘J</b> assistant &nbsp;·&nbsp; <b className="mono">Esc</b> close
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

const AccountPanel: FC<{
  name: string | undefined; isAdmin: boolean;
  changePassword: (current: string, next: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}> = ({ name, isAdmin, changePassword }) => {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) return showToast('Use at least 8 characters');
    setBusy(true);
    const r = await changePassword(cur, next);
    setBusy(false);
    if (r.ok) { setCur(''); setNext(''); showToast('Password changed'); } else showToast(r.error, 5000);
  };

  return (
    <div className="panel">
      <h3>Your account</h3>
      <form style={{ padding: '0 18px 16px', maxWidth: 520 }} onSubmit={submit}>
        <div style={{ fontSize: 12, color: 'var(--mut)', marginBottom: 10 }}>Signed in as <b>{name || 'You'}</b> · {isAdmin ? 'Admin' : 'Agent'}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={(e) => setCur(e.target.value)} style={{ width: 170 }} required />
          <input type="password" autoComplete="new-password" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} style={{ width: 170 }} required minLength={8} />
          <button className="btn" type="submit" disabled={busy || !cur || !next}>{busy ? 'Changing…' : 'Change password'}</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 8 }}>
          Passwords are stored as a hash — nobody, including the admin, can read yours back; an admin can only reset it.
        </div>
      </form>
    </div>
  );
};

const WorkspacePanel: FC<{ settings: ApiSettings; products: ApiProduct[] }> = ({ settings, products }) => {
  const [pushDays, setPushDays] = useState(String(settings.remPushDays));
  const [win, setWin] = useState(settings.remDefaultWin);
  const [product, setProduct] = useState(settings.defaultProductId ?? '');
  const update = useUpdateSettings();
  const dirty = pushDays !== String(settings.remPushDays) || win !== settings.remDefaultWin || product !== (settings.defaultProductId ?? '');

  const save = () => {
    const n = Number(pushDays);
    if (!Number.isInteger(n) || n < 1 || n > 90) return showToast('Push window is 1–90 days');
    update.mutate({ remPushDays: n, remDefaultWin: win, defaultProductId: product || null }, { onSuccess: () => showToast('Settings saved') });
  };

  return (
    <div className="panel">
      <h3>Workspace</h3>
      <div style={{ padding: '0 18px 16px', display: 'flex', flexDirection: 'column', gap: 13, maxWidth: 520 }}>
        <label style={{ display: 'block' }}>
          <div className="lbl">Push selected reminders forward by</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <input type="number" min={1} max={90} value={pushDays} style={{ width: 80 }} onChange={(e) => setPushDays(e.target.value)} />
            <span style={{ fontSize: 11, color: 'var(--dim)' }}>days — what "Send after N days" uses on the Reminders page</span>
          </div>
        </label>
        <label style={{ display: 'block' }}>
          <div className="lbl">Default window when opening Reminders</div>
          <select className="q" style={{ width: 180, marginTop: 4 }} value={win} onChange={(e) => setWin(e.target.value as ApiSettings['remDefaultWin'])}>
            {REM_WIN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label style={{ display: 'block' }}>
          <div className="lbl">Default product for new customers</div>
          <select className="q" style={{ width: 220, marginTop: 4 }} value={product} onChange={(e) => setProduct(e.target.value)}>
            <option value="">None</option>
            {products.filter((p) => p.isActive !== false || p.id === product).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div><button className="btn pri" disabled={!dirty || update.isPending} onClick={save}>{update.isPending ? 'Saving…' : 'Save'}</button></div>
      </div>
    </div>
  );
};

const ProductsPanel: FC<{ products: ApiProduct[] }> = ({ products }) => {
  const save = useSaveProduct();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const sorted = [...products].sort((a, b) => Number(b.isActive !== false) - Number(a.isActive !== false) || a.name.localeCompare(b.name));

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return showToast('A product needs a code and a name');
    save.mutate({ code, name, isActive: true }, { onSuccess: (p) => { setCode(''); setName(''); showToast(`${p.name} added`); } });
  };
  const rename = (p: ApiProduct, changes: Partial<ApiProduct>) => {
    const next = { ...p, ...changes };
    if (!next.name.trim() || !next.code.trim() || (next.name === p.name && next.code === p.code && next.isActive === p.isActive)) return;
    save.mutate({ id: p.id, code: next.code, name: next.name, isActive: next.isActive !== false });
  };

  return (
    <div className="panel">
      <h3>Products <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--dim)' }}>what files can be logged under</span></h3>
      <div style={{ padding: '0 18px 16px' }}>
        {sorted.map((p) => (
          <div key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0', opacity: p.isActive === false ? 0.55 : 1 }}>
            <input defaultValue={p.code} aria-label="Code" style={{ width: 80, fontSize: 12 }} onBlur={(e) => rename(p, { code: e.target.value })} />
            <input defaultValue={p.name} aria-label="Name" style={{ width: 260, fontSize: 12 }} onBlur={(e) => rename(p, { name: e.target.value })} />
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => rename(p, { isActive: p.isActive === false })}>
              {p.isActive === false ? 'Reactivate' : 'Deactivate'}
            </button>
          </div>
        ))}
        <form onSubmit={add} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
          <input placeholder="Code, e.g. TL" value={code} onChange={(e) => setCode(e.target.value)} style={{ width: 80, fontSize: 12 }} />
          <input placeholder="Name, e.g. Term Loan" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 260, fontSize: 12 }} />
          <button className="btn" type="submit" style={{ fontSize: 11 }} disabled={save.isPending}><IconPlus />Add product</button>
        </form>
        <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 8 }}>
          Deactivating hides a product from new files; files already logged under it keep it.
        </div>
      </div>
    </div>
  );
};

const LendersPanel: FC = () => {
  const lendersQ = useLenders();
  const create = useCreateLender();
  const del = useDeleteLender();
  const [name, setName] = useState('');
  const lenders = [...(lendersQ.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (lenders.some((l) => l.name.toLowerCase() === name.trim().toLowerCase())) return showToast('That lender is already on the list');
    create.mutate(name, { onSuccess: (l) => { setName(''); showToast(`${l.name} added — set their terms on the lender's page`); } });
  };

  return (
    <div className="panel">
      <h3>Lenders <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--dim)' }}>agreement and payout terms live on each lender's page</span></h3>
      <div style={{ padding: '0 18px 16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {lenders.map((l) => (
            <span className="chip" key={l.id} style={{ color: 'var(--mut)' }}>
              {l.name}
              <button
                title={`Remove ${l.name}`} aria-label={`Remove ${l.name}`} style={{ marginLeft: 5, color: 'var(--red)' }}
                onClick={() => { if (window.confirm(`Remove ${l.name} from the lender list? Files already with them keep the name.`)) del.mutate(l.id); }}
              >
                <IconX />
              </button>
            </span>
          ))}
        </div>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input placeholder="New lender name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 260, fontSize: 12 }} />
          <button className="btn" type="submit" style={{ fontSize: 11 }} disabled={create.isPending}><IconPlus />Add lender</button>
        </form>
      </div>
    </div>
  );
};

const ChecklistPanel: FC = () => {
  const itemsQ = useChecklistItems();
  const [editing, setEditing] = useState(false);
  const groups = useMemo(() => {
    const items = itemsQ.data ?? [];
    const scopes: { key: string; title: string; entityType: EntityType | null; scope: 'CUSTOMER' | 'LENDER'; items: ApiChecklistItem[] }[] = [
      ...ENTITY_TYPES.map((et) => ({
        key: et, title: `${ENTITY_TYPE_LABELS[et]} checklist`, entityType: et, scope: 'CUSTOMER' as const,
        items: items.filter((i) => i.scope !== 'LENDER' && i.entityType === et),
      })),
      { key: 'LENDER', title: 'Lender empanelment checklist', entityType: null, scope: 'LENDER' as const, items: items.filter((i) => i.scope === 'LENDER') },
    ];
    return scopes;
  }, [itemsQ.data]);

  return (
    <>
      <div className="panel">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          Document checklists
          <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--dim)' }}>what a customer or lender must supply — used on the Documents page</span>
          <button className={`btn${editing ? ' pri' : ' gh'}`} style={{ marginLeft: 'auto', fontSize: 11 }} onClick={() => setEditing((e) => !e)}>
            {editing ? 'Done editing' : <><IconPlus />Edit checklists</>}
          </button>
        </h3>
      </div>
      {groups.map(({ key, ...g }) => <ChecklistGroup key={key} {...g} editing={editing} />)}
    </>
  );
};

const ChecklistGroup: FC<{
  title: string; entityType: EntityType | null; scope: 'CUSTOMER' | 'LENDER'; items: ApiChecklistItem[]; editing: boolean;
}> = ({ title, entityType, scope, items, editing }) => {
  const save = useSaveChecklistItem();
  const del = useDeleteChecklistItem();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newCat, setNewCat] = useState('');

  const cats = useMemo(() => {
    const m = new Map<string, ApiChecklistItem[]>();
    [...items].sort((a, b) => a.sortOrder - b.sortOrder).forEach((i) => m.set(i.category || 'Other', [...(m.get(i.category || 'Other') ?? []), i]));
    return m;
  }, [items]);
  const maxSort = items.reduce((m, i) => Math.max(m, i.sortOrder), 0);

  const add = (category: string) => {
    const docName = (drafts[category] || '').trim();
    if (!docName) return;
    if (items.some((i) => i.docName.toLowerCase() === docName.toLowerCase())) return showToast('Already on this checklist');
    save.mutate({ scope, entityType, category, docName, sortOrder: maxSort + 1, isRequired: true }, {
      onSuccess: () => setDrafts((p) => ({ ...p, [category]: '' })),
    });
  };

  const categories = [...cats.keys(), ...(newCat.trim() && !cats.has(newCat.trim()) ? [newCat.trim()] : [])];

  return (
    <div className="panel">
      <h3>{title} · {items.length} items{scope === 'CUSTOMER' && ` · ${items.filter((i) => i.phase === 'pre').length} before login`}</h3>
      {scope === 'CUSTOMER' && (
        <div style={{ padding: '0 18px 8px', fontSize: 11, color: 'var(--dim)' }}>
          <b style={{ color: 'var(--teal)' }}>PRE</b> items are asked for from the start; the rest only once one of the customer’s files reaches Login.
          {editing && ' Click a tag to switch it.'}
        </div>
      )}
      <div style={{ padding: '0 18px 16px' }}>
        {!categories.length && <div style={{ fontSize: 12, color: 'var(--dim)' }}>Nothing on this checklist yet.</div>}
        {categories.map((cat) => (
          <div key={cat} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gold)', marginBottom: 4 }}>{cat}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: editing ? 6 : 0 }}>
              {(cats.get(cat) ?? []).map((i) => (
                <span className="chip" style={{ color: 'var(--mut)' }} key={i.id}>
                  {scope === 'CUSTOMER' && (
                    <button
                      disabled={!editing || save.isPending}
                      title={editing ? `Switch to ${i.phase === 'pre' ? 'after' : 'before'} login` : i.phase === 'pre' ? 'Asked before login' : 'Asked once a file reaches Login'}
                      onClick={() => save.mutate({
                        id: i.id, scope, entityType, category: i.category, docName: i.docName, sortOrder: i.sortOrder, isRequired: i.isRequired,
                        phase: i.phase === 'pre' ? 'post' : 'pre',
                      })}
                      style={{
                        fontSize: 9, fontWeight: 700, letterSpacing: '.04em', marginRight: 5, padding: '1px 4px', borderRadius: 4,
                        cursor: editing ? 'pointer' : 'default',
                        ...(i.phase === 'pre' ? { color: 'var(--teal)', border: '1px solid var(--teal)' } : { color: 'var(--dim)', border: '1px solid var(--line)' }),
                      }}
                    >
                      {i.phase === 'pre' ? 'PRE' : 'POST'}
                    </button>
                  )}
                  {i.docName}
                  {editing && (
                    <button title="Remove" aria-label={`Remove ${i.docName}`} style={{ marginLeft: 5, color: 'var(--red)' }} onClick={() => del.mutate(i.id)}><IconX /></button>
                  )}
                </span>
              ))}
            </div>
            {editing && (
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  placeholder={`Add a document to ${cat}`} style={{ flex: 1, maxWidth: 320, fontSize: 12 }}
                  value={drafts[cat] || ''}
                  onChange={(e) => setDrafts((p) => ({ ...p, [cat]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(cat); } }}
                />
                <button className="btn gh" style={{ fontSize: 11 }} disabled={save.isPending} onClick={() => add(cat)}><IconPlus />Add</button>
              </div>
            )}
          </div>
        ))}
        {editing && (
          <input
            placeholder="New category…" value={newCat} onChange={(e) => setNewCat(e.target.value)}
            style={{ maxWidth: 220, fontSize: 12, marginTop: 4 }}
          />
        )}
      </div>
    </div>
  );
};

export default Settings;
