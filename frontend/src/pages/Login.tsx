import { useState, type FC } from 'react';
import { useAuth } from '../context/AuthContext';

export const Login: FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!email.trim() || !password) { setErr('Enter your email and password.'); return; }
    setBusy(true);
    setErr('');
    const r = await login(email, password);
    if (!r.ok) { setErr(r.error); setBusy(false); }
  };

  return (
    <div style={{ maxWidth: 360, margin: '70px auto' }} className="panel">
      <div style={{ padding: '22px 22px 4px' }}>
        <h1 style={{ fontSize: 19 }}>Finotero</h1>
        <div className="subT">Sign in to your book</div>
      </div>
      <div style={{ padding: '10px 22px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ fontSize: 12, color: 'var(--mut)' }}>
          Email
          <input
            type="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
            value={email} onChange={(e) => setEmail(e.target.value)}
            style={{ width: '100%', marginTop: 4 }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>
        <label style={{ fontSize: 12, color: 'var(--mut)' }}>
          Password
          <input
            type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
            style={{ width: '100%', marginTop: 4 }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>
        {err && <div style={{ color: 'var(--red)', fontSize: 12 }}>{err}</div>}
        <button className="btn pri" style={{ justifyContent: 'center', marginTop: 2 }} onClick={submit} disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <div style={{ fontSize: 11, color: 'var(--dim)', lineHeight: 1.6 }}>
          Forgotten your password? Your admin can set a new one for you.
        </div>
      </div>
    </div>
  );
};

export default Login;
