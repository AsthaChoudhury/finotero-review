import { useMemo, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { LEAD_STAGES, LEAD_PAGE, lstg } from '../types/lead';
import { DEFAULT_ENTITY_TYPE } from '../types/company';
import { LeadDrawer, draftFromLead, AGENT_FIELDS, type LeadDraft } from '../components/shared/LeadDrawer';
import { CommonActions } from '../components/shared/CommonActions';
import { NewLeadModal } from '../components/shared/NewLeadModal';
import { showToast } from '../components/shared/Toast';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import {
    leadDate, toNextAt, useDeals, useLeads, usePendingLeadChangeRequests, useProducts, useUsers,
    type ApiLead, type ApiLeadChangeRequest,
} from '../lib/queries';
import { useConvertLead, useDecideLeadChange, useDeleteLead, useProposeLeadChange, useUpdateLead, strOrNull } from '../lib/mutations';

interface Stats {
    total: number;
    by: Record<string, number>;
    due: number;
    unassigned: number;
    converted: number;
}

const todayISO = () => new Date().toISOString().slice(0, 10);
const isDue = (l: ApiLead, t: string) => !!l.nextAt && leadDate(l.nextAt) <= t;
const isConverted = (l: ApiLead) => !!l.convertedDealId || l.stage === 'converted';

const computeStats = (leads: ApiLead[]): Stats => {
    const by: Record<string, number> = {};
    LEAD_STAGES.forEach(([id]) => (by[id] = 0));
    leads.forEach((l) => { by[l.stage] = (by[l.stage] || 0) + 1; });
    const t = todayISO();
    return {
        total: leads.length,
        by,
        due: leads.filter((l) => isDue(l, t)).length,
        unassigned: leads.filter((l) => !l.assignedToId).length,
        converted: leads.filter(isConverted).length,
    };
};

const CHANGE_LABEL: Record<string, string> = { stage: 'Stage', note: 'Comment', nextAt: 'Follow up' };
const showChange = (k: string, v: string | null) =>
    !v ? '—' : k === 'stage' ? lstg(v)[1] : k === 'nextAt' ? leadDate(v) : v.slice(0, 60);

export const Leads: FC = () => {
    const navigate = useNavigate();
    const { currentUser } = useAuth();
    const isAdmin = currentUser?.role === 'ADMIN';

    const leadsQ = useLeads();
    const dealsQ = useDeals();
    const pendingQ = usePendingLeadChangeRequests(isAdmin);
    const usersQ = useUsers(isAdmin);
    const productsQ = useProducts();

    const updateLead = useUpdateLead();
    const proposeChange = useProposeLeadChange();
    const decide = useDecideLeadChange();
    const convertLead = useConvertLead();
    const deleteLead = useDeleteLead();

    const leads = useMemo(() => leadsQ.data ?? [], [leadsQ.data]);
    const [openLeadId, setOpenLeadId] = useState<string | null>(null);
    const [reqSelected, setReqSelected] = useState<Set<string>>(new Set());
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [importOpen, setImportOpen] = useState(false);
    const [newOpen, setNewOpen] = useState(false);
    const [bulkTarget, setBulkTarget] = useState('');

    const userName = (id: string | null) => {
        if (!id) return 'Unassigned';
        if (id === currentUser?.id) return 'You';
        return usersQ.data?.find((u) => u.id === id)?.name ?? 'Agent';
    };
    const agentUsers = (usersQ.data ?? []).filter((u) => u.role === 'AGENT' && u.isActive !== false);

    const stats = useMemo(() => computeStats(leads), [leads]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const t = todayISO();
        return leads
            .filter((l) => {
                if (filter === 'unassigned' && l.assignedToId) return false;
                if (filter === 'due' && !isDue(l, t)) return false;
                if (!['all', 'unassigned', 'due'].includes(filter) && l.stage !== filter) return false;
                if (q && !`${l.name} ${l.phone ?? ''} ${l.email ?? ''} ${l.companyName ?? ''} ${l.source ?? ''}`.toLowerCase().includes(q)) return false;
                return true;
            })
            .sort((a, b) => (leadDate(a.nextAt) || '9999').localeCompare(leadDate(b.nextAt) || '9999') || a.name.localeCompare(b.name));
    }, [leads, query, filter]);

    const pages = Math.max(1, Math.ceil(filtered.length / LEAD_PAGE));
    const curPage = Math.min(page, pages - 1);
    const rows = filtered.slice(curPage * LEAD_PAGE, curPage * LEAD_PAGE + LEAD_PAGE);

    const allPending = pendingQ.data ?? [];
    const pendingFor = (leadId: string) => allPending.filter((r) => r.leadId === leadId);
    const openLead = leads.find((l) => l.id === openLeadId) || null;

    const canWork = (l: ApiLead) => isAdmin || (!!currentUser && l.assignedToId === currentUser.id);

    const handleSave = (draft: LeadDraft, reason: string) => {
        if (!openLead) return;
        const before = draftFromLead(openLead);
        const diff = (Object.keys(draft) as (keyof LeadDraft)[]).filter((k) => draft[k] !== before[k]);
        if (!diff.length) { setOpenLeadId(null); return; }
        const close = { onSuccess: () => setOpenLeadId(null) };

        if (isAdmin) {
            const changes: Partial<ApiLead> = {};
            diff.forEach((k) => {
                if (k === 'nextDate') changes.nextAt = toNextAt(draft.nextDate);
                else if (k === 'name') changes.name = draft.name.trim();
                else if (k === 'stage') changes.stage = draft.stage;
                else changes[k] = strOrNull(draft[k]);
            });
            if (changes.name === '') { showToast('A lead needs a name'); return; }
            updateLead.mutate({ lead: openLead, changes }, close);
            return;
        }

        const proposable = diff.filter((k) => AGENT_FIELDS.includes(k));
        if (proposable.includes('nextDate') && !draft.nextDate) {
            showToast('Clearing the follow-up date needs an admin — pick a new date instead');
            return;
        }
        if (!proposable.length) { setOpenLeadId(null); return; }
        proposeChange.mutate({
            leadId: openLead.id,
            stage: proposable.includes('stage') ? draft.stage : null,
            note: proposable.includes('note') ? draft.note : null,
            nextAt: proposable.includes('nextDate') ? toNextAt(draft.nextDate) : null,
            reason,
        }, close);
    };

    const decideRequest = (req: ApiLeadChangeRequest, approve: boolean) =>
        decide.mutate({ requestId: req.id, leadId: req.leadId, approve });

    const applyBulkAssign = () => {
        if (!bulkTarget) return;
        const assignedToId = bulkTarget === '__none' ? null : bulkTarget;
        const targets = (selected.size ? leads.filter((l) => selected.has(l.id)) : filtered)
            .filter((l) => l.assignedToId !== assignedToId);
        if (!targets.length) return;
        targets.forEach((lead) => updateLead.mutate({ lead, changes: { assignedToId } }));
        showToast(`${assignedToId ? 'Assigning' : 'Unassigning'} ${targets.length} lead${targets.length === 1 ? '' : 's'}`);
        setSelected(new Set());
        setBulkTarget('');
    };

    const openCustomerFor = (l: ApiLead) => {
        const deal = dealsQ.data?.find((d) => d.id === l.convertedDealId);
        return deal ? () => navigate(`/customers/${deal.companyId}`) : undefined;
    };

    const kpi = (label: string, val: number, onClick: () => void, tone?: string) => (
        <button key={label} className="panel" onClick={onClick} style={{ padding: '11px 13px', textAlign: 'left', flex: 1, minWidth: 104, cursor: 'pointer' }}>
            <div style={{ fontSize: 19, fontWeight: 600, color: tone }}>{val}</div>
            <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>{label}</div>
        </button>
    );

    const chip = (key: string, label: string, n?: number) => (
        <button
            key={key}
            className={`btn${filter === key ? ' pri' : ' gh'}`}
            style={{ fontSize: 11 }}
            onClick={() => { setFilter(key); setPage(0); }}
        >
            {label}{n !== undefined && <span style={{ opacity: 0.65 }}> {n}</span>}
        </button>
    );

    const header = (
        <div className="top">
            <div><h1>Leads</h1><div className="subT">Cold-outreach contacts, worked toward a customer</div></div>
            <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => setNewOpen(true)}>New lead</button>
                <CommonActions />
            </div>
            {newOpen && currentUser && (
                <NewLeadModal
                    isAdmin={isAdmin} currentUserId={currentUser.id} agents={agentUsers} products={productsQ.data ?? []}
                    onClose={() => setNewOpen(false)}
                    onCreated={(lead) => { setNewOpen(false); setOpenLeadId(lead.id); }}
                />
            )}
        </div>
    );

    if (leadsQ.isError) {
        return (
            <>
                {header}
                <div className="body">
                    <div className="empty" style={{ color: 'var(--red)' }}>
                        Couldn't load leads: {errorMessage(leadsQ.error)}{' '}
                        <button className="btn gh" style={{ fontSize: 11 }} onClick={() => leadsQ.refetch()}>Retry</button>
                    </div>
                </div>
            </>
        );
    }
    if (leadsQ.isPending) {
        return <>{header}<div className="body"><div className="empty">Loading leads…</div></div></>;
    }

    const agentRows = usersQ.data
        ? agentUsers.map((u) => ({ id: u.id, name: u.name }))
        : [...new Set(leads.map((l) => l.assignedToId).filter((x): x is string => !!x))].map((id) => ({ id, name: userName(id) }));

    return (
        <>
            {header}
            <div className="body">
                <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 12 }}>
                    {kpi('Total leads', stats.total, () => { setFilter('all'); setPage(0); })}
                    {kpi('Not touched yet', stats.by.new || 0, () => { setFilter('new'); setPage(0); })}
                    {kpi('Contacted', stats.by.contacted || 0, () => { setFilter('contacted'); setPage(0); })}
                    {kpi('Interested', stats.by.interested || 0, () => { setFilter('interested'); setPage(0); }, 'var(--amb)')}
                    {kpi('Qualified', stats.by.qualified || 0, () => { setFilter('qualified'); setPage(0); }, 'var(--grn)')}
                    {kpi('Due today', stats.due, () => { setFilter('due'); setPage(0); }, stats.due ? 'var(--amb)' : undefined)}
                    {kpi('Converted', stats.converted, () => { setFilter('converted'); setPage(0); }, 'var(--grn)')}
                    {isAdmin && kpi('Unassigned', stats.unassigned, () => { setFilter('unassigned'); setPage(0); }, stats.unassigned ? 'var(--amb)' : undefined)}
                </div>

                {isAdmin && pendingQ.isError && (
                    <div className="empty" style={{ color: 'var(--red)', marginBottom: 12 }}>
                        Couldn't load pending approvals: {errorMessage(pendingQ.error)}
                    </div>
                )}
                {isAdmin && allPending.length > 0 && (
                    <div className="panel" style={{ padding: 16, marginBottom: 12, borderColor: 'var(--amb)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 2 }}>
                            <div style={{ fontWeight: 600, fontSize: 14, flex: 1 }}>{allPending.length} change{allPending.length === 1 ? '' : 's'} waiting on you</div>
                            <button className="btn" style={{ fontSize: 11 }} disabled={decide.isPending} onClick={() => allPending.forEach((r) => decideRequest(r, true))}>Approve all {allPending.length}</button>
                            {reqSelected.size > 0 && (
                                <>
                                    <button className="btn pri" style={{ fontSize: 11 }} onClick={() => { allPending.filter((r) => reqSelected.has(r.id)).forEach((r) => decideRequest(r, true)); setReqSelected(new Set()); }}>Approve {reqSelected.size} selected</button>
                                    <button className="btn gh" style={{ fontSize: 11 }} onClick={() => { allPending.filter((r) => reqSelected.has(r.id)).forEach((r) => decideRequest(r, false)); setReqSelected(new Set()); }}>Reject {reqSelected.size}</button>
                                </>
                            )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 8 }}>Nothing below has been applied to a lead yet.</div>
                        <div style={{ maxHeight: 320, overflow: 'auto' }}>
                            {allPending.slice(0, 60).map((r) => {
                                const l = leads.find((x) => x.id === r.leadId);
                                return (
                                    <div key={r.id} style={{ borderTop: '1px solid var(--line)', padding: '8px 0', display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                                        <input
                                            type="checkbox" style={{ marginTop: 3 }} checked={reqSelected.has(r.id)}
                                            onChange={(e) => setReqSelected((prev) => { const next = new Set(prev); e.target.checked ? next.add(r.id) : next.delete(r.id); return next; })}
                                        />
                                        <div style={{ flex: 1, minWidth: 230 }}>
                                            <button className="lnk" style={{ fontWeight: 600 }} onClick={() => setOpenLeadId(r.leadId)}>{l?.name || '(lead)'}</button>
                                            <span style={{ fontSize: 11, color: 'var(--dim)' }}> · {userName(r.requestedById)}</span>
                                            {Object.keys(r.changes).map((k) => (
                                                <div key={k} style={{ fontSize: 12, marginTop: 2 }}>
                                                    <span style={{ color: 'var(--mut)' }}>{CHANGE_LABEL[k] || k}</span>:{' '}
                                                    <span style={{ textDecoration: 'line-through', color: 'var(--dim)' }}>{showChange(k, r.changes[k].from)}</span>{' '}
                                                    → <b>{showChange(k, r.changes[k].to)}</b>
                                                </div>
                                            ))}
                                            {r.reason && <div style={{ fontSize: 11, color: 'var(--mut)', marginTop: 2 }}>“{r.reason}”</div>}
                                        </div>
                                        <div style={{ display: 'flex', gap: 6 }}>
                                            <button className="btn pri" style={{ fontSize: 11 }} onClick={() => decideRequest(r, true)}>Approve</button>
                                            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => decideRequest(r, false)}>Reject</button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {isAdmin && leads.length > 0 && (
                    <div className="panel" style={{ padding: 14, marginBottom: 12 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 9 }}>How the list is moving</div>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--dim)' }}>
                                        <th style={{ padding: '5px 9px' }}>Agent</th><th style={{ padding: '5px 9px' }}>Leads</th>
                                        <th style={{ padding: '5px 9px' }}>Untouched</th><th style={{ padding: '5px 9px' }}>Contacted</th>
                                        <th style={{ padding: '5px 9px' }}>Interested</th><th style={{ padding: '5px 9px' }}>Qualified</th>
                                        <th style={{ padding: '5px 9px' }}>Converted</th><th style={{ padding: '5px 9px' }}>Due</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[...agentRows, { id: '', name: 'Unassigned' }].map((u) => {
                                        const ls = leads.filter((l) => (l.assignedToId || '') === u.id);
                                        if (!ls.length && u.id) return null;
                                        const c = (stage: string) => ls.filter((l) => l.stage === stage).length;
                                        const t = todayISO();
                                        return (
                                            <tr
                                                key={u.id || 'unassigned'} className="clkRow" style={{ borderTop: '1px solid var(--line)', cursor: 'pointer' }}
                                                title={u.id ? `Open ${u.name}'s book` : 'Show unassigned leads'}
                                                onClick={() => (u.id ? navigate(`/team?agent=${u.id}`) : (setFilter('unassigned'), setPage(0)))}
                                            >
                                                <td style={{ padding: '6px 9px' }}>{u.id
                                                    ? <button className="lnk" style={{ fontWeight: 600 }}>{u.name}</button>
                                                    : <button className="lnk" style={{ color: 'var(--amb)' }}>Unassigned</button>}</td>
                                                <td className="mono" style={{ padding: '6px 9px' }}>{ls.length}</td>
                                                <td className="mono" style={{ padding: '6px 9px', color: 'var(--dim)' }}>{c('new')}</td>
                                                <td className="mono" style={{ padding: '6px 9px' }}>{c('contacted')}</td>
                                                <td className="mono" style={{ padding: '6px 9px', color: 'var(--amb)' }}>{c('interested')}</td>
                                                <td className="mono" style={{ padding: '6px 9px', color: 'var(--grn)' }}>{c('qualified')}</td>
                                                <td className="mono" style={{ padding: '6px 9px', color: 'var(--grn)' }}>{ls.filter(isConverted).length}</td>
                                                <td className="mono" style={{ padding: '6px 9px' }}>{ls.filter((l) => isDue(l, t)).length}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {isAdmin && importOpen && (
                    <div className="panel" style={{ padding: 16, marginBottom: 12 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 2 }}>Import more leads</div>
                        <div style={{ fontSize: 12, color: 'var(--mut)', margin: '6px 0 10px' }}>
                            Lead import isn't available yet — the importer brings in customers and their lender files.{' '}
                            <button className="lnk" onClick={() => navigate('/import')}>Import customers instead</button>
                        </div>
                        <button className="btn gh" onClick={() => setImportOpen(false)}>Close</button>
                    </div>
                )}

                <div className="panel" style={{ padding: 16 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                        <input
                            placeholder="Search name, phone, email, company"
                            style={{ fontSize: 12, padding: '4px 8px', minWidth: 210 }}
                            value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }}
                        />
                        {chip('all', 'All', stats.total)}
                        {chip('due', 'Due', stats.due)}
                        {LEAD_STAGES.map(([id, label]) => chip(id, label, stats.by[id] || 0))}
                        {isAdmin && chip('unassigned', 'Unassigned', stats.unassigned)}
                        {isAdmin && (
                            <button className="btn pri" style={{ fontSize: 11, marginLeft: 'auto' }} onClick={() => setImportOpen((o) => !o)}>Import</button>
                        )}
                    </div>

                    {isAdmin && (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--mut)', flexWrap: 'wrap', marginBottom: 10 }}>
                            <span>{selected.size ? <>Assign <b>{selected.size} selected</b></> : <>Assign all <b>{filtered.length} shown</b></>} to</span>
                            <select style={{ fontSize: 12 }} value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value)}>
                                <option value="">—</option>
                                {agentUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                                <option value="__none">Unassign</option>
                            </select>
                            <button className="btn" style={{ fontSize: 11 }} disabled={!bulkTarget} onClick={applyBulkAssign}>Apply</button>
                            {!usersQ.data && <span style={{ fontSize: 11, color: 'var(--dim)' }}>Team list unavailable — only unassigning works right now.</span>}
                            {selected.size > 0 && <button className="btn gh" style={{ fontSize: 11 }} onClick={() => setSelected(new Set())}>Clear selection</button>}
                        </div>
                    )}

                    {rows.length ? (
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--dim)' }}>
                                        {isAdmin && (
                                            <th style={{ padding: '6px 8px' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={rows.length > 0 && rows.every((l) => selected.has(l.id))}
                                                    onChange={(e) => {
                                                        setSelected((prev) => {
                                                            const next = new Set(prev);
                                                            rows.forEach((l) => (e.target.checked ? next.add(l.id) : next.delete(l.id)));
                                                            return next;
                                                        });
                                                    }}
                                                />
                                            </th>
                                        )}
                                        <th style={{ padding: '6px 10px' }}>Lead</th>
                                        <th style={{ padding: '6px 10px' }}>Phone</th>
                                        <th style={{ padding: '6px 10px' }}>Stage</th>
                                        <th style={{ padding: '6px 10px' }}>Follow up</th>
                                        {isAdmin && <th style={{ padding: '6px 10px' }}>Assigned to</th>}
                                        <th style={{ padding: '6px 10px' }}>Comment</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((l) => {
                                        const s = lstg(l.stage);
                                        const nPending = pendingFor(l.id).length;
                                        return (
                                            <tr key={l.id} style={{ borderTop: '1px solid var(--line)' }}>
                                                {isAdmin && (
                                                    <td style={{ padding: '8px 8px' }}>
                                                        <input
                                                            type="checkbox" checked={selected.has(l.id)}
                                                            onChange={(e) => {
                                                                setSelected((prev) => {
                                                                    const next = new Set(prev);
                                                                    e.target.checked ? next.add(l.id) : next.delete(l.id);
                                                                    return next;
                                                                });
                                                            }}
                                                        />
                                                    </td>
                                                )}
                                                <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                                    <button className="lnk" style={{ fontWeight: 600 }} onClick={() => setOpenLeadId(l.id)}>{l.name || '—'}</button>
                                                    {nPending > 0 && (
                                                        <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 6px', borderRadius: 9, border: '1px solid var(--amb)', color: 'var(--amb)' }}>
                                                            {nPending} pending
                                                        </span>
                                                    )}
                                                    {l.convertedDealId && <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--grn)' }}>customer</span>}
                                                    {(l.companyName || l.source) && (
                                                        <div style={{ fontSize: 11, color: 'var(--dim)' }}>
                                                            {[l.companyName, l.source].filter(Boolean).join(' · ')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="mono" style={{ padding: '8px 10px', fontSize: 12, whiteSpace: 'nowrap' }}>{l.phone || '—'}</td>
                                                <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ fontSize: 12, color: s[2] }}>{s[1]}</span>
                                                </td>
                                                <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', fontSize: 12 }}>{leadDate(l.nextAt) || '—'}</td>
                                                {isAdmin && <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', fontSize: 12 }}>{userName(l.assignedToId)}</td>}
                                                <td style={{ padding: '8px 10px', fontSize: 12, color: 'var(--mut)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.note}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div style={{ padding: 26, textAlign: 'center', fontSize: 12, color: 'var(--mut)' }}>
                            {leads.length ? 'No leads match this view.' : isAdmin ? 'No leads yet.' : 'No leads assigned to you yet.'}
                        </div>
                    )}

                    {pages > 1 && (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 12, fontSize: 12 }}>
                            <button className="btn gh" style={{ fontSize: 11 }} disabled={!curPage} onClick={() => setPage(0)}>First</button>
                            <button className="btn gh" style={{ fontSize: 11 }} disabled={!curPage} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
                            <span style={{ color: 'var(--mut)' }}>{curPage * LEAD_PAGE + 1}–{Math.min(filtered.length, (curPage + 1) * LEAD_PAGE)} of {filtered.length}</span>
                            <button className="btn gh" style={{ fontSize: 11 }} disabled={curPage >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}>Next</button>
                            <button className="btn gh" style={{ fontSize: 11 }} disabled={curPage >= pages - 1} onClick={() => setPage(pages - 1)}>Last</button>
                        </div>
                    )}
                </div>
            </div>

            {openLead && (
                <LeadDrawer
                    key={openLead.id}
                    lead={openLead}
                    isAdmin={isAdmin}
                    canWork={canWork(openLead)}
                    userName={userName}
                    saving={updateLead.isPending || proposeChange.isPending}
                    onClose={() => setOpenLeadId(null)}
                    onSave={handleSave}
                    onDecide={decideRequest}
                    onDelete={isAdmin ? () => {
                        if (window.confirm(`Delete the lead ${openLead.name}? This can't be undone from the app.`)) {
                            deleteLead.mutate(openLead.id, { onSuccess: () => setOpenLeadId(null) });
                        }
                    } : undefined}
                    onConvert={isAdmin ? () => convertLead.mutate(
                        { lead: openLead, entityType: DEFAULT_ENTITY_TYPE },
                        { onSuccess: ({ companyId }) => { setOpenLeadId(null); navigate(`/customers/${companyId}`); } },
                    ) : undefined}
                    converting={convertLead.isPending}
                    onOpenCustomer={openCustomerFor(openLead)}
                />
            )}
        </>
    );
};

export default Leads;
