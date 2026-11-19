import { Fragment, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { FC } from 'react';
import { fmtA, fmtD, isSettled } from '../types/pipeline';
import { IconFilter, IconPlus, IconArrow, IconWhatsapp, IconMail, IconPencil } from '../components/icons/icon';
import { CommonActions } from '../components/shared/CommonActions';
import { NewlyAssigned } from '../components/shared/NewlyAssigned';
import { CustomerComposer } from '../components/shared/Composers';
import { EditableCell } from '../components/customers/Editablecell';
import { StageSelect } from '../components/customers/Stageselect';
import { MandateSelect } from '../components/customers/Mandateselect';
import { DocButton } from '../components/customers/Docbutton';
import { CustomerFilterBar, type CustomerFilters } from '../components/customers/Customerfilterbar';
import { DEFAULT_ENTITY_TYPE } from '../types/company';
import { LogFileModal } from '../components/customers/LogFileModal';
import { PickCell } from '../components/shared/PickCell';
import { showToast } from '../components/shared/Toast';
import {
    docProgress, useAllCompanyDocuments, useApplications, useChecklistItems, useCompanies, useDeals, useLenders,
    useProducts, useUsers, type ApiApplication, type ApiCompanyDocument, type ApiDeal,
} from '../lib/queries';
import {
    useChangeApplicationStatus, useClaimDeal, useCreateCustomer, useUpdateApplication, useUpdateDeal, numOrNull, strOrNull,
} from '../lib/mutations';
import { errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { findDuplicate } from '../lib/customerMatch';
import { openNewCustomer } from '../lib/newCustomerBus';

type Scope = 'live' | 'stalled' | 'all' | 'pool';

const ROWCAP = 6;

const emptyFilters: CustomerFilters = {
    stageFilter: '', product: '', lender: '', minAmt: '', maxAmt: '', referredBy: '',
};

interface DealRow {
    deal: ApiDeal;
    companyName: string;
    applications: ApiApplication[];
}

const DAY = 86400000;
const daysSince = (iso: string) => Math.round((Date.now() - new Date(iso).getTime()) / DAY);

export const Customers: FC = () => {
    const navigate = useNavigate();
    const { currentUser } = useAuth();
    const dealsQ = useDeals();
    const appsQ = useApplications();
    const lendersQ = useLenders();
    const productsQ = useProducts();
    const usersQ = useUsers(currentUser?.role === 'ADMIN');
    const companiesQ = useCompanies();
    const checklistQ = useChecklistItems();
    const docsQ = useAllCompanyDocuments();
    const deals = useMemo(() => dealsQ.data ?? [], [dealsQ.data]);
    const docsByCompany = useMemo(() => {
        const m = new Map<string, ApiCompanyDocument[]>();
        (docsQ.data ?? []).forEach((d) => { const l = m.get(d.companyId) ?? []; l.push(d); m.set(d.companyId, l); });
        return m;
    }, [docsQ.data]);
    const apps = useMemo(() => appsQ.data ?? [], [appsQ.data]);

    const updateDeal = useUpdateDeal();
    const updateApp = useUpdateApplication();
    const changeStatus = useChangeApplicationStatus();
    const createCustomer = useCreateCustomer();
    const claim = useClaimDeal();
    const isAdmin = currentUser?.role === 'ADMIN';
    const canWork = (d: ApiDeal) => isAdmin || (!!currentUser && d.assignedToId === currentUser.id);
    const [logDeal, setLogDeal] = useState<ApiDeal | null>(null);
    const [nudge, setNudge] = useState<{ companyId: string; dealId: string; channel: 'whatsapp' | 'email' } | null>(null);
    const [editLenderOf, setEditLenderOf] = useState<string | null>(null);
    const lenderOpts = useMemo(() => [...(lendersQ.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [lendersQ.data]);
    const productOpts = useMemo(() => (productsQ.data ?? []).filter((p) => p.isActive !== false), [productsQ.data]);
    const [newName, setNewName] = useState('');

    const lenderName = (id: string | null) => (id && lendersQ.data?.find((l) => l.id === id)?.name) || '';
    const productName = (id: string | null) => (id && productsQ.data?.find((p) => p.id === id)?.name) || '';
    const userName = (id: string | null) => (id ? usersQ.data?.find((u) => u.id === id)?.name ?? 'Assigned' : null);
    const appLender = (a: ApiApplication) => a.lenderName || 'Unassigned';
    const appProduct = (a: ApiApplication) => a.productName || productName(a.productId);

    const [search, setSearch] = useState('');
    const [params] = useSearchParams();
    const [scope, setScope] = useState<Scope>(
        (['live', 'stalled', 'all', 'pool'] as const).find((k) => k === params.get('scope')) ?? 'live',
    );
    const [wide, setWide] = useState(false);
    const [filterOpen, setFilterOpen] = useState(false);
    const [filters, setFilters] = useState<CustomerFilters>(emptyFilters);
    const [expandedDeal, setExpandedDeal] = useState<Set<string>>(new Set());

    const allRows = useMemo<DealRow[]>(() => deals.map((deal) => ({
        deal,
        companyName: deal.companyName,
        applications: apps.filter((a) => a.dealId === deal.id),
    })), [deals, apps]);

    const isStalled = (a: ApiApplication) => {
        const ref = a.stageAt || a.loginDate;
        return !isSettled(a.status) && !!ref && daysSince(ref) > 7 && !a.nextActionDate;
    };
    const scoped = useMemo(() => {
        let r = allRows;
        if (scope === 'live') r = r.filter((row) => row.applications.some((a) => !isSettled(a.status)));
        if (scope === 'stalled') r = r.filter((row) => row.applications.some(isStalled));
        if (scope === 'pool') r = r.filter((row) => !row.deal.assignedToId);
        if (search.trim()) {
            const q = search.toLowerCase();
            r = r.filter((row) =>
                row.companyName.toLowerCase().includes(q) ||
                row.applications.some((a) => appLender(a).toLowerCase().includes(q)));
        }
        if (filters.stageFilter) {
            r = r.filter((row) => row.applications.some((a) => a.status === filters.stageFilter));
        }
        if (filters.product) {
            r = r.filter((row) => row.applications.some((a) => {
                const p = productsQ.data?.find((x) => x.id === a.productId);
                return p ? p.code === filters.product || p.name === filters.product : a.productName === filters.product;
            }));
        }
        if (filters.lender) {
            r = r.filter((row) => row.applications.some((a) => appLender(a) === filters.lender));
        }
        if (filters.referredBy) {
            r = r.filter((row) => (row.deal.referrer ?? '').toLowerCase().includes(filters.referredBy.toLowerCase()));
        }
        const min = numOrNull(filters.minAmt);
        const max = numOrNull(filters.maxAmt);
        if (min != null) r = r.filter((row) => (row.deal.amountRequested ?? 0) >= min);
        if (max != null) r = r.filter((row) => (row.deal.amountRequested ?? 0) <= max);
        return r;
    }, [allRows, scope, search, filters, productsQ.data]); // eslint-disable-line react-hooks/exhaustive-deps

    const totalFiles = scoped.reduce((s, r) => s + r.applications.length, 0);
    const poolCount = deals.filter((d) => !d.assignedToId).length;

    const stageCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        allRows.forEach((r) => r.applications.forEach((a) => {
            if (!isSettled(a.status)) counts[a.status] = (counts[a.status] || 0) + 1;
        }));
        return counts;
    }, [allRows]);

    const lendersInUse = useMemo(
        () => [...new Set(allRows.flatMap((r) => r.applications.map(appLender)))]
            .filter((l) => l !== 'Unassigned').sort((a, b) => a.localeCompare(b)),
        [allRows],
    );

    const activeFilterCount = [
        filters.stageFilter, filters.product, filters.lender, filters.minAmt, filters.maxAmt, filters.referredBy,
    ].filter(Boolean).length;

    const patchDeal = (deal: ApiDeal, changes: Partial<ApiDeal>) => {
        if (!canWork(deal)) { showToast('Claim this customer first to make changes'); return; }
        updateDeal.mutate({ deal, changes });
    };

    const addCustomer = () => {
        const name = newName.trim();
        if (!name || createCustomer.isPending) return;
        if (findDuplicate({ name }, { companies: companiesQ.data ?? [], deals: dealsQ.data ?? [], meId: currentUser?.id, isAdmin })) {
            setNewName(''); openNewCustomer(name); return;
        }
        createCustomer.mutate({ name, entityType: DEFAULT_ENTITY_TYPE }, {
            onSuccess: ({ company }) => { setNewName(''); navigate(`/customers/${company.id}`); },
        });
    };

    const failed = [dealsQ, appsQ, lendersQ, productsQ].find((q) => q.isError);
    const loading = [dealsQ, appsQ, lendersQ, productsQ].some((q) => q.isPending);

    const toggleExpanded = (dealId: string) => {
        setExpandedDeal((prev) => {
            const next = new Set(prev);
            next.has(dealId) ? next.delete(dealId) : next.add(dealId);
            return next;
        });
    };

    return (
        <>
            {nudge && <CustomerComposer companyId={nudge.companyId} dealId={nudge.dealId} channel={nudge.channel} onClose={() => setNudge(null)} />}
            {logDeal && (
                <LogFileModal
                    deal={logDeal} companyName={logDeal.companyName} applications={apps.filter((a) => a.dealId === logDeal.id)}
                    lenders={lendersQ.data ?? []} products={productsQ.data ?? []} isAdmin={isAdmin}
                    onClose={() => setLogDeal(null)}
                />
            )}
            <div className="top">
                <div>
                    <h1>Customers</h1>
                    <div className="subT">Every file, every column, in one view</div>
                </div>

                <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                        type="search" placeholder="Search customers, lenders…" aria-label="Search customers and lenders"
                        style={{ width: 190 }} value={search} onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="tabs">
                        {([['live', 'Live'], ['stalled', 'Stalled'], ['all', 'All'], ['pool', `Unclaimed${poolCount ? ` (${poolCount})` : ''}`]] as const).map(([k, l]) => (
                            <button key={k} className={`tab${scope === k ? ' on' : ''}`} onClick={() => setScope(k)}>{l}</button>
                        ))}
                    </div>
                    <button
                        className={`btn${filterOpen || activeFilterCount ? ' pri' : ''}`}
                        onClick={() => setFilterOpen((o) => !o)}
                    >
                        <IconFilter />Filter{activeFilterCount ? <span className="mono"> ({activeFilterCount})</span> : ''}
                    </button>
                    <CommonActions />
                </div>
            </div>

            <div className="body">
                <NewlyAssigned />
                {failed ? (
                    <div className="empty" style={{ color: 'var(--red)' }}>
                        Couldn't load customers: {errorMessage(failed.error)}{' '}
                        <button className="btn gh" style={{ fontSize: 11 }} onClick={() => failed.refetch()}>Retry</button>
                    </div>
                ) : loading ? (
                    <div className="empty">Loading customers…</div>
                ) : <>
                <CustomerFilterBar
                    open={filterOpen}
                    filters={filters}
                    lendersInUse={lendersInUse}
                    stageCounts={stageCounts}
                    onChange={setFilters}
                    onClear={() => setFilters(emptyFilters)}
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '9px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--mut)' }}>
                        {scoped.length} deals · {totalFiles} files
                    </span>
                    <button className="btn gh" style={{ marginLeft: 'auto', fontSize: 11 }} onClick={() => setWide((w) => !w)}>
                        {wide ? 'Fewer columns' : 'More columns'}
                    </button>
                </div>

                <div className="tw">
                    <table className={`custT${wide ? ' wide' : ''}`}>
                        <thead>
                            <tr>
                                <th className="nm heroH" style={{ zIndex: 4 }}>Customer</th>
                                <th className="heroH2">Existing lender</th>
                                <th className="heroH2" style={{ textAlign: 'right' }}>Amount</th>
                                <th className="heroH2">Mandate</th>
                                <th className="heroH2">Documents</th>
                                <th className="heroH2">Nudge</th>
                                <th>Lender</th>
                                <th>Product</th>
                                <th>Status</th>
                                <th>Login</th>
                                <th style={{ textAlign: 'right' }}>Logged</th>
                                <th style={{ textAlign: 'right' }}>Sanctioned</th>
                                <th>Sanc/Rej</th>
                                {wide && <th>Remarks — Lender</th>}
                                <th style={{ textAlign: 'right' }}>File</th>
                                {wide && <>
                                    <th>Renewal</th><th>Remarks</th><th>Referred by</th>
                                </>}
                            </tr>
                        </thead>
                        <tbody>
                            {scoped.map(({ deal: d, companyName, applications: allApps }) => {
                                const openAll = expandedDeal.has(d.id);
                                const list = openAll ? allApps : allApps.slice(0, ROWCAP);
                                const hidden = allApps.length - list.length;
                                const rowSpan = (list.length || 1) + (hidden > 0 || (openAll && allApps.length > ROWCAP) ? 1 : 0);

                                const company = companiesQ.data?.find((c) => c.id === d.companyId);
                                const docs = company && checklistQ.data
                                    ? docProgress(company.entityType, checklistQ.data, docsByCompany.get(company.id) ?? [],
                                        (appsQ.data ?? []).filter((a) => a.companyId === company.id))
                                    : null;
                                const assignedName = userName(d.assignedToId);
                                const existingLenderName = lenderName(d.existingLenderId);

                                const heroCells = (
                                    <>
                                        <td className="nm cs hero" rowSpan={rowSpan}>
                                            <button className="heroName" title={companyName} onClick={() => navigate(`/customers/${d.companyId}`)}>{companyName}</button>
                                            <div style={{ marginTop: 3, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                <PickCell
                                                    value={d.productId} options={productOpts} placeholder="add product" blankLabel="No product"
                                                    disabled={!canWork(d)} title="The product this deal is for" onPick={(v) => patchDeal(d, { productId: v })}
                                                />
                                                {assignedName
                                                    ? <span className="ownTag" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 9, border: '1px solid var(--line)', color: 'var(--mut)', whiteSpace: 'nowrap' }}>{d.assignedToId === currentUser?.id ? 'Yours' : assignedName}</span>
                                                    : isAdmin
                                                        ? <span className="ownTag" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 9, border: '1px solid var(--line)', color: 'var(--amb)', whiteSpace: 'nowrap' }}>Unassigned</span>
                                                        : <button className="btn pri" style={{ fontSize: 10, padding: '1px 8px' }} disabled={claim.isPending} title="Take this customer on" onClick={() => claim.mutate(d.id)}>Claim</button>}
                                            </div>
                                        </td>
                                        <td className="cs hero" rowSpan={rowSpan}>
                                            <PickCell
                                                value={d.existingLenderId} options={lenderOpts} placeholder={existingLenderName || 'add lender'} blankLabel="None"
                                                disabled={!canWork(d)} title="Who they bank with today" onPick={(v) => patchDeal(d, { existingLenderId: v })}
                                            />
                                        </td>
                                        <td className="cs hero mono" rowSpan={rowSpan} style={{ textAlign: 'right' }}>
                                            <EditableCell value={d.amountRequested} type="num" onCommit={(v) => patchDeal(d, { amountRequested: numOrNull(v) })} />
                                        </td>
                                        <td className="cs hero" rowSpan={rowSpan}>
                                            <MandateSelect status={d.mandateStatus ?? 'pending'} compact onChange={(v) => patchDeal(d, { mandateStatus: v })} />
                                            <div style={{ marginTop: 2, fontSize: 11, color: 'var(--dim)' }}>
                                                <EditableCell value={d.mandateFeePct} type="num" placeholder="fee %" muted width={52} onCommit={(v) => patchDeal(d, { mandateFeePct: numOrNull(v) })} />
                                            </div>
                                        </td>
                                        <td className="cs hero" rowSpan={rowSpan}>
                                            {docs && docs.need.length > 0 ? (
                                                <DocButton
                                                    need={docs.need.length} inHand={docs.inHand.length} queryCount={docs.query.length}
                                                    hasOutstanding={docs.pending.length + docs.query.length > 0}
                                                    onClick={() => navigate(`/customers/${d.companyId}`)}
                                                />
                                            ) : <span style={{ fontSize: 11, color: 'var(--dim)' }}>—</span>}
                                        </td>
                                        <td className="cs hero heroEnd" rowSpan={rowSpan}>
                                            <span style={{ display: 'flex', gap: 2 }}>
                                                <button title="Message over WhatsApp" aria-label="Message over WhatsApp" disabled={!canWork(d)} onClick={() => setNudge({ companyId: d.companyId, dealId: d.id, channel: 'whatsapp' })}><IconWhatsapp /></button>
                                                <button title="Message by email" aria-label="Message by email" disabled={!canWork(d)} onClick={() => setNudge({ companyId: d.companyId, dealId: d.id, channel: 'email' })}><IconMail /></button>
                                            </span>
                                        </td>
                                    </>
                                );

                                const tailCells = wide ? (
                                    <>
                                        <td className="cs" rowSpan={rowSpan}><EditableCell value={d.renewalDate} type="date" muted onCommit={(v) => patchDeal(d, { renewalDate: strOrNull(v) })} /></td>
                                        <td className="cs" rowSpan={rowSpan}><EditableCell value={d.remarks} muted width={120} onCommit={(v) => patchDeal(d, { remarks: strOrNull(v) })} /></td>
                                        <td className="cs" rowSpan={rowSpan}><EditableCell value={d.referrer} muted width={100} onCommit={(v) => patchDeal(d, { referrer: strOrNull(v) })} /></td>
                                    </>
                                ) : null;

                                if (!list.length) {
                                    return (
                                        <tr key={d.id} className="newc">
                                            {heroCells}
                                            <td colSpan={wide ? 9 : 8}>
                                                <button
                                                    className="btn gh" style={{ fontSize: 12 }} disabled={!canWork(d)}
                                                    title={canWork(d) ? undefined : 'Claim this customer first'} onClick={() => setLogDeal(d)}
                                                >
                                                    <IconPlus />Log with lenders
                                                </button>
                                            </td>
                                            {tailCells}
                                        </tr>
                                    );
                                }

                                return (
                                    <Fragment key={d.id}>
                                        {list.map((a, i) => (
                                            <tr key={a.id} className={i === 0 ? 'newc' : undefined}>
                                                {i === 0 && heroCells}
                                                <td style={{ fontWeight: 500 }}>
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                                                        <button className="heroLink" title={`Open the lender — ${appLender(a)}`} style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={() => a.lenderName && navigate(`/lenders/${encodeURIComponent(a.lenderName)}`)}>
                                                            {appLender(a)}
                                                        </button>
                                                        {canWork(d) && (editLenderOf === a.id
                                                            ? <select
                                                                autoFocus className="qin" value={a.lenderId ?? ''} style={{ maxWidth: 160, fontSize: 12 }}
                                                                onBlur={() => setEditLenderOf(null)}
                                                                onChange={(e) => { setEditLenderOf(null); if (e.target.value && e.target.value !== a.lenderId) updateApp.mutate({ app: a, changes: { lenderId: e.target.value } }); }}
                                                            >
                                                                {lenderOpts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                                            </select>
                                                            : <button className="lnk" title="Change lender on this file" aria-label="Change lender on this file" onClick={() => setEditLenderOf(a.id)}><IconPencil /></button>)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <PickCell
                                                        value={a.productId} options={productOpts} placeholder={appProduct(a) || '—'}
                                                        disabled={!canWork(d)} title="Change the product on this file"
                                                        onPick={(v) => v && updateApp.mutate({ app: a, changes: { productId: v } })}
                                                    />
                                                </td>
                                                <td>
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        <StageSelect status={a.status} short onChange={(v) => changeStatus.mutate({ app: a, to: v })} />
                                                    </span>
                                                </td>
                                                <td style={{ fontSize: 12, color: 'var(--mut)' }}>{fmtD(a.loginDate)}</td>
                                                <td className="mono" style={{ textAlign: 'right' }}>{fmtA(a.loggedAmount)}</td>
                                                <td className="mono" style={{ textAlign: 'right' }}>{fmtA(a.sanctionedAmount)}</td>
                                                <td style={{ fontSize: 12, color: 'var(--mut)' }}>{fmtD(a.outcomeDate)}</td>
                                                {wide && <td><EditableCell value={a.lenderRemarks} muted width={120} onCommit={(v) => updateApp.mutate({ app: a, changes: { lenderRemarks: strOrNull(v) } })} /></td>}
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    <button className="rowOpen" title={`Open ${companyName} × ${appLender(a)}`} onClick={() => navigate(`/file/${a.id}`)}>Open<IconArrow /></button>
                                                </td>
                                                {i === 0 && wide && tailCells}
                                            </tr>
                                        ))}
                                        {(hidden > 0 || (openAll && allApps.length > ROWCAP)) && (
                                            <tr key={`${d.id}-more`}>
                                                <td colSpan={wide ? 9 : 8} style={{ background: '#FCFDFE' }}>
                                                    <button className="btn gh" style={{ fontSize: 12, color: 'var(--mut)' }} onClick={() => toggleExpanded(d.id)}>
                                                        {hidden > 0 ? `Show ${hidden} more lender${hidden === 1 ? '' : 's'}` : 'Show fewer'}
                                                    </button>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                            <tr>
                                <td colSpan={wide ? 18 : 14} style={{ background: 'var(--surface)' }}>
                                    <input
                                        placeholder={createCustomer.isPending ? 'Adding…' : '＋ Type a customer name and press Enter'}
                                        style={{ width: 320, background: 'transparent', border: 'none', color: 'var(--mut)' }}
                                        value={newName} disabled={createCustomer.isPending}
                                        onChange={(e) => setNewName(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && addCustomer()}
                                    />
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                </>}
            </div>
        </>
    );
};

export default Customers;