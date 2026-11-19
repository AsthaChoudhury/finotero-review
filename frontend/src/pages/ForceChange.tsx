import { useState, type FC } from 'react';
import { useAuth } from '../context/AuthContext';

export const ForceChange: FC = () => {
  const { changePassword, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!current) { setErr('Enter the temporary password your admin gave you.'); return; }
    if (!pw || pw.length < 8) { setErr('Use at least 8 characters.'); return; }
    if (pw !== pw2) { setErr("Passwords don't match."); return; }
    setBusy(true);
    setErr('');
    const r = await changePassword(current, pw);
    if (!r.ok) setErr(r.error);
    setBusy(false);
  };

  return (
    <div style={{ maxWidth: 360, margin: '70px auto' }} className="panel">
      <div style={{ padding: '22px 22px 4px' }}>
        <h1 style={{ fontSize: 19 }}>Choose your password</h1>
        <div className="subT">Your admin set a temporary one for you</div>
      </div>
      <div style={{ padding: '10px 22px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ fontSize: 12, color: 'var(--mut)' }}>
          Temporary password
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} style={{ width: '100%', marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--mut)' }}>
          New password
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ width: '100%', marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--mut)' }}>
          Confirm
          <input
            type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)}
            style={{ width: '100%', marginTop: 4 }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>
        {err && <div style={{ color: 'var(--red)', fontSize: 12 }}>{err}</div>}
        <button className="btn pri" style={{ justifyContent: 'center' }} onClick={submit} disabled={busy}>
          {busy ? 'Saving…' : 'Save and continue'}
        </button>
        <button className="btn gh" style={{ justifyContent: 'center' }} onClick={logout}>Sign out</button>
      </div>
    </div>
  );
};

export default ForceChange;
