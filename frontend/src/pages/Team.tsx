import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fmtA, isSettled } from '../types/pipeline';
import { IconPlus } from '../components/icons/icon';
import { CommonActions } from '../components/shared/CommonActions';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import { useApplications, useDeals, useProducts, useUsers, type ApiApplication } from '../lib/queries';
import { useCreateUser, useResetUserPassword, useUpdateDeal, useUpdateUser } from '../lib/mutations';
import { showToast } from '../components/shared/Toast';

interface AgentStats { custN: number; liveN: number; pipeVal: number; overdue: number; disb: number }

export const Team: FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';

  const usersQ = useUsers(isAdmin);
  const dealsQ = useDeals();
  const appsQ = useApplications();
  const productsQ = useProducts();
  const updateDeal = useUpdateDeal();
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const resetPassword = useResetUserPassword();

  const [teamQ, setTeamQ] = useState('');
  const [params] = useSearchParams();
  const [teamFilt, setTeamFilt] = useState(params.get('agent') || 'all');
  const bookRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (params.get('agent') && !scrolled.current && bookRef.current) {
      scrolled.current = true;
      bookRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulkTo, setBulkTo] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newRole, setNewRole] = useState<'AGENT' | 'ADMIN'>('AGENT');
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPin, setResetPin] = useState('');

  const bulkAssign = async () => {
    const picked = (dealsQ.data ?? []).filter((d) => sel.has(d.id) && (d.assignedToId || '') !== bulkTo);
    const results = await Promise.allSettled(picked.map((deal) => updateDeal.mutateAsync({ deal, changes: { assignedToId: bulkTo || null } })));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const who = bulkTo ? agentUsers.find((u) => u.id === bulkTo)?.name : 'nobody';
    if (ok) showToast(`${ok} deal${ok === 1 ? '' : 's'} assigned to ${who}`);
    setSel(new Set());
  };

  const addAgent = () => {
    if (!newName.trim() || !newEmail.trim()) { showToast('Enter a name and an email'); return; }
    if (newPin.length < 8) { showToast('Temporary password needs at least 8 characters'); return; }
    createUser.mutate(
      { name: newName.trim(), email: newEmail.trim(), role: newRole, temporaryPassword: newPin },
      { onSuccess: () => { setNewName(''); setNewEmail(''); setNewPin(''); setNewRole('AGENT'); } },
    );
  };

  const submitReset = (userId: string) => {
    if (resetPin.length < 8) { showToast('Temporary password needs at least 8 characters'); return; }
    resetPassword.mutate({ userId, temporaryPassword: resetPin }, {
      onSuccess: () => { setResetFor(null); setResetPin(''); },
    });
  };

  const users = useMemo(() => usersQ.data ?? [], [usersQ.data]);
  const deals = useMemo(() => dealsQ.data ?? [], [dealsQ.data]);
  const apps = useMemo(() => appsQ.data ?? [], [appsQ.data]);

  const agentUsers = users.filter((u) => u.role === 'AGENT' && u.isActive !== false);
  const productName = (id: string | null) => productsQ.data?.find((p) => p.id === id)?.name ?? '';

  const unassignedC = deals.filter((d) => !d.assignedToId).length;
  const unassignedA = apps.filter((a) => {
    const d = deals.find((x) => x.id === a.dealId);
    return d && !d.assignedToId && !isSettled(a.status);
  }).length;

  const statsFor = (uid: string): AgentStats => {
    const myDeals = deals.filter((d) => d.assignedToId === uid);
    const dealIds = new Set(myDeals.map((d) => d.id));
    const myApps = apps.filter((a) => dealIds.has(a.dealId));
    const live = myApps.filter((a) => !isSettled(a.status));
    const t0 = new Date().toISOString().slice(0, 10);
    const overdue = live.filter((a) => a.nextActionDate && a.nextActionDate <= t0).length;
    const pipeVal = live.reduce((s, a) => s + (a.loggedAmount || 0), 0);
    const disb = myApps.filter((a) => a.status === 'disbursed').length;
    return { custN: new Set(myDeals.map((d) => d.companyId)).size, liveN: live.length, pipeVal, overdue, disb };
  };

  const dealRows = useMemo(() => {
    const tq = teamQ.trim().toLowerCase();
    const agentName = (id: string | null) => users.find((u) => u.id === id)?.name ?? '';
    return deals
      .map((d) => ({ d, live: apps.filter((a) => a.dealId === d.id && !isSettled(a.status)) }))
      .filter(({ d, live }) => {
        if (teamFilt === 'unassigned' && d.assignedToId) return false;
        if (teamFilt === 'active' && !live.length) return false;
        if (!['all', 'unassigned', 'active'].includes(teamFilt) && d.assignedToId !== teamFilt) return false;
        if (tq && !`${d.companyName} ${d.referrer || ''} ${productName(d.productId)}`.toLowerCase().includes(tq)) return false;
        return true;
      })
      .sort((a, b) => (agentName(a.d.assignedToId) || '￿').localeCompare(agentName(b.d.assignedToId) || '￿') || a.d.companyName.localeCompare(b.d.companyName));
  }, [deals, apps, users, teamQ, teamFilt]); // eslint-disable-line react-hooks/exhaustive-deps

  const lendCell = (live: ApiApplication[]) => {
    const ns = live.map((a) => a.lenderName || 'Unassigned');
    if (!ns.length) return '—';
    const head = ns.slice(0, 3).join(', ');
    return ns.length > 3 ? `${head} +${ns.length - 3}` : head;
  };

  const header = (
    <div className="top"><div><h1>Team</h1><div className="subT">Who holds what</div></div>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
        <CommonActions />
      </div></div>
  );

  if (!isAdmin) {
    return <>{header}<div className="body"><div className="empty">Only admins can manage the team.</div></div></>;
  }

  const queries = [usersQ, dealsQ, appsQ, productsQ];
  const failed = queries.find((q) => q.isError);
  if (failed) {
    return (
      <>
        {header}
        <div className="body">
          <div className="empty" style={{ color: 'var(--red)' }}>
            Couldn't load the team: {errorMessage(failed.error)}{' '}
            <button className="btn gh" style={{ fontSize: 11 }} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>Retry</button>
          </div>
        </div>
      </>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return <>{header}<div className="body"><div className="empty">Loading team…</div></div></>;
  }

  return (
    <>
      {header}
      <div className="body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="teamCards">
            {agentUsers.map((u) => {
              const s = statsFor(u.id);
              return (
                <div key={u.id} className="panel teamCard" style={{ cursor: 'pointer' }} title="Show this agent's deals" onClick={() => setTeamFilt(u.id)}>
                  <div className="teamCardHead">
                    <span className="teamCardName" title={u.name}>{u.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--acc)', flex: 'none' }}>View book ›</span>
                  </div>
                  <div className="teamStats">
                    {([['Customers', s.custN], ['Live files', s.liveN], ['Pipeline', fmtA(s.pipeVal)], ['Overdue', s.overdue]] as const).map(([l, v]) => (
                      <div className="teamStat" key={l}>
                        <div className="lbl">{l}</div>
                        <div className="v mono" style={{ color: l === 'Overdue' && s.overdue ? 'var(--red)' : undefined }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="panel teamCard">
              <div className="teamCardHead"><span className="teamCardName">Unassigned</span></div>
              <div className="teamStats">
                <div className="teamStat"><div className="lbl">Deals</div><div className="v mono">{unassignedC}</div></div>
                <div className="teamStat"><div className="lbl">Files</div><div className="v mono">{unassignedA}</div></div>
              </div>
            </div>
          </div>

          <div className="panel" style={{ padding: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Agents</div>
            <div className="tw" style={{ maxHeight: 'none', border: 'none', borderRadius: 0 }}>
            <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--dim)' }}>
                  <th style={{ padding: '6px 10px' }}>Name</th><th style={{ padding: '6px 10px' }}>Role</th>
                  <th style={{ padding: '6px 10px' }}>Email</th><th style={{ padding: '6px 10px' }}>Password</th>
                  <th style={{ padding: '6px 10px' }} />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isMe = u.id === currentUser?.id;
                  return (
                  <tr key={u.id} style={{ borderTop: '1px solid var(--line)', opacity: u.isActive === false ? 0.55 : undefined }}>
                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                      {u.role === 'AGENT' ? <button className="lnk" style={{ fontWeight: 600 }} onClick={() => setTeamFilt(u.id)}>{u.name}</button> : <span style={{ fontWeight: 600 }}>{u.name}</span>}
                      {isMe && <span style={{ fontSize: 11, color: 'var(--dim)' }}> (you)</span>}
                      {u.isActive === false && <span style={{ fontSize: 11, color: 'var(--dim)' }}> · deactivated</span>}
                    </td>
                    <td style={{ padding: '8px 10px', fontSize: 12 }}>
                      {isMe
                        ? <span style={{ color: 'var(--dim)' }}>{u.role === 'ADMIN' ? 'Admin' : 'Agent'}</span>
                        : (
                          <select
                            style={{ fontSize: 12 }} value={u.role}
                            onChange={(e) => updateUser.mutate({ user: u, changes: { role: e.target.value as 'AGENT' | 'ADMIN' } })}
                          >
                            <option value="AGENT">Agent</option><option value="ADMIN">Admin</option>
                          </select>
                        )}
                    </td>
                    <td className="mono" style={{ padding: '8px 10px', color: 'var(--mut)', fontSize: 12 }}>{u.email}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--dim)', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {resetFor === u.id ? (
                        <span style={{ display: 'inline-flex', gap: 4 }}>
                          <input
                            type="password" autoComplete="new-password" placeholder="New temporary password" autoFocus
                            style={{ width: 170, fontSize: 12 }} value={resetPin} onChange={(e) => setResetPin(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && submitReset(u.id)}
                          />
                          <button className="btn pri" style={{ fontSize: 11 }} disabled={resetPassword.isPending} onClick={() => submitReset(u.id)}>Set</button>
                          <button className="btn gh" style={{ fontSize: 11 }} onClick={() => { setResetFor(null); setResetPin(''); }}>Cancel</button>
                        </span>
                      ) : (
                        <>
                          {u.lockedUntil
                            ? <span style={{ color: 'var(--red)' }} title={`Too many wrong passwords — unlocks at ${new Date(u.lockedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, or reset it now`}>Locked</span>
                            : u.mustChangePassword ? 'Temporary' : 'Set'}
                          {!isMe && u.isActive !== false && <> · <button className="lnk" style={{ fontSize: 11 }} onClick={() => { setResetFor(u.id); setResetPin(''); }}>reset</button></>}
                        </>
                      )}
                    </td>
                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                      {u.role === 'AGENT' && (
                        <button className="btn" style={{ fontSize: 11 }} onClick={() => setTeamFilt(u.id)}>View book</button>
                      )}{' '}
                      {!isMe && (u.isActive === false
                        ? <button className="btn gh" style={{ fontSize: 11 }} onClick={() => updateUser.mutate({ user: u, changes: { isActive: true } })}>Reactivate</button>
                        : <button
                            className="btn gh" style={{ fontSize: 11 }} title="Deactivate — signs them out; their deals stay assigned"
                            onClick={() => {
                              if (window.confirm(`Deactivate ${u.name}? They'll be signed out and can't sign in. Their deals stay assigned to them until you reassign them.`)) {
                                updateUser.mutate({ user: u, changes: { isActive: false } });
                              }
                            }}
                          >Remove</button>)}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <input placeholder="Agent name" style={{ flex: 1, minWidth: 140, fontSize: 12 }} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <input type="email" placeholder="Email — they sign in with this" style={{ flex: 1, minWidth: 180, fontSize: 12 }} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
              <input type="password" autoComplete="new-password" placeholder="Temporary password" style={{ width: 160, fontSize: 12 }} value={newPin} onChange={(e) => setNewPin(e.target.value)} />
              <select style={{ fontSize: 12 }} value={newRole} onChange={(e) => setNewRole(e.target.value as 'AGENT' | 'ADMIN')}>
                <option value="AGENT">Agent</option><option value="ADMIN">Admin</option>
              </select>
              <button className="btn pri" disabled={createUser.isPending} onClick={addAgent}><IconPlus />{createUser.isPending ? 'Adding…' : 'Add agent'}</button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 6 }}>They'll be asked to choose their own password the first time they sign in.</div>
          </div>

          <div className="panel" style={{ padding: 16 }} ref={bookRef}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Assign work</div>
            <div style={{ fontSize: 11, color: 'var(--dim)', marginBottom: 10 }}>
              One owner per deal. Whoever holds it has every right on that requirement — lender files, documents, forwarding, drafts and escalation.
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
              <input placeholder="Find a customer" style={{ fontSize: 12, padding: '4px 8px', minWidth: 170 }} value={teamQ} onChange={(e) => setTeamQ(e.target.value)} />
              {([['all', `All (${deals.length})`], ['unassigned', `Unassigned (${unassignedC})`], ['active', 'With live files'],
              ...agentUsers.map((u) => [u.id, u.name] as [string, string])] as [string, string][]).map(([k, l]) => (
                <button key={k} className={`btn${teamFilt === k ? ' pri' : ' gh'}`} style={{ fontSize: 11 }} onClick={() => setTeamFilt(k)}>{l}</button>
              ))}
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dim)' }}>{dealRows.length} shown</span>
            </div>
            {sel.size > 0 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, padding: '7px 10px', background: 'var(--raise)', borderRadius: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>{sel.size} selected</span>
                <span style={{ fontSize: 12, color: 'var(--mut)' }}>assign to</span>
                <select style={{ fontSize: 12, padding: '3px 6px' }} value={bulkTo} onChange={(e) => setBulkTo(e.target.value)}>
                  <option value="">Unassigned</option>
                  {agentUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                <button className="btn pri" style={{ fontSize: 11 }} disabled={updateDeal.isPending} onClick={bulkAssign}>Assign</button>
                <button className="btn gh" style={{ fontSize: 11 }} onClick={() => setSel(new Set())}>Clear</button>
              </div>
            )}
            {dealRows.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--dim)' }}>
                      <th style={{ padding: '6px 4px 6px 10px', width: 24 }}>
                        <input
                          type="checkbox" aria-label="Select all shown"
                          checked={dealRows.length > 0 && dealRows.every(({ d }) => sel.has(d.id))}
                          onChange={(e) => setSel(e.target.checked ? new Set(dealRows.map(({ d }) => d.id)) : new Set())}
                        />
                      </th>
                      <th style={{ padding: '6px 10px' }}>Customer</th><th style={{ padding: '6px 10px' }}>Assigned to</th>
                      <th style={{ padding: '6px 10px' }}>Product</th><th style={{ padding: '6px 10px' }}>Live files</th>
                      <th style={{ padding: '6px 10px' }}>Lenders</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dealRows.map(({ d, live }) => (
                      <tr key={d.id} style={{ borderTop: '1px solid var(--line)' }}>
                        <td style={{ padding: '8px 4px 8px 10px' }}>
                          <input
                            type="checkbox" aria-label={`Select ${d.companyName}`} checked={sel.has(d.id)}
                            onChange={(e) => setSel((prev) => { const next = new Set(prev); if (e.target.checked) next.add(d.id); else next.delete(d.id); return next; })}
                          />
                        </td>
                        <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}><button className="lnk" onClick={() => navigate(`/customers/${d.companyId}`)}>{d.companyName}</button></td>
                        <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                          <select
                            style={{ fontSize: 12, padding: '3px 6px' }} value={d.assignedToId || ''}
                            onChange={(e) => updateDeal.mutate({ deal: d, changes: { assignedToId: e.target.value || null } })}
                          >
                            <option value="">Unassigned</option>
                            {agentUsers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            {d.assignedToId && !agentUsers.some((u) => u.id === d.assignedToId) && (
                              <option value={d.assignedToId}>
                                {(() => { const h = users.find((u) => u.id === d.assignedToId); return h ? `${h.name}${h.isActive === false ? ' (deactivated)' : ''}` : 'Someone else'; })()}
                              </option>
                            )}
                          </select>
                        </td>
                        <td style={{ padding: '8px 10px', fontSize: 12, color: 'var(--mut)', whiteSpace: 'nowrap' }}>{productName(d.productId) || '—'}</td>
                        <td className="mono" style={{ padding: '8px 10px', fontSize: 12 }}>{live.length}</td>
                        <td style={{ padding: '8px 10px', fontSize: 11, color: 'var(--dim)', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lendCell(live)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div style={{ padding: 18, fontSize: 12, color: 'var(--mut)' }}>No customers match that.</div>}
          </div>
        </div>
      </div>
    </>
  );
};

export default Team;
