import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDeals } from '../../lib/queries';
import { useAuth } from '../../context/AuthContext';

const seenKey = (uid: string) => `finotero.seenAssign.${uid}`;
const readSeen = (uid: string) => { try { return localStorage.getItem(seenKey(uid)) ?? ''; } catch { return ''; } };

export const NewlyAssigned: FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const dealsQ = useDeals();
  const uid = currentUser?.id ?? '';
  const [seen, setSeen] = useState(() => (uid ? readSeen(uid) : ''));
  if (!uid || currentUser?.role === 'ADMIN') return null;

  const fresh = (dealsQ.data ?? [])
    .filter((d) => d.assignedToId === uid && d.assignedById && d.assignedById !== uid && d.assignedAt && d.assignedAt > seen)
    .sort((a, b) => (b.assignedAt ?? '').localeCompare(a.assignedAt ?? ''));
  if (!fresh.length) return null;

  const dismiss = () => {
    const now = new Date().toISOString();
    try { localStorage.setItem(seenKey(uid), now); } catch { }
    setSeen(now);
  };
  const n = new Set(fresh.map((d) => d.companyId)).size;
  return (
    <div className="panel" style={{ padding: '11px 14px', marginBottom: 12, borderColor: '#EADFC4', background: '#FBF8F0', display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{n} customer{n === 1 ? '' : 's'} newly assigned to you</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 5, fontSize: 12 }}>
          {fresh.slice(0, 8).map((d) => (
            <button key={d.id} className="lnk" onClick={() => navigate(`/customers/${d.companyId}`)}>{d.companyName}</button>
          ))}
          {fresh.length > 8 && <span style={{ color: 'var(--dim)' }}>+{fresh.length - 8} more</span>}
        </div>
      </div>
      <button className="btn gh" style={{ fontSize: 11 }} onClick={dismiss}>Got it</button>
    </div>
  );
};
