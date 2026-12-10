import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Icon } from '../components/icons';
import { Btn, Card, Field, PageHead, PasswordInput, Tabs, useToast } from '../components/ui';
import { post, setToken } from '../lib/api';
import { useAuth, type Profile } from '../lib/auth';

export function Login() {
  const [sp] = useSearchParams();
  const [portal, setPortal] = useState<'staff' | 'client'>(sp.get('portal') === 'client' ? 'client' : 'staff');
  useEffect(() => {
    setPortal(sp.get('portal') === 'client' ? 'client' : 'staff');
  }, [sp]);
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { login, user } = useAuth();
  const nav = useNavigate();
  if (user) return <Navigate to={user.mustChangePassword ? '/account/password' : user.type === 'client' ? '/portal' : '/staff'} replace />;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const u = await login(username.trim(), password, portal);
      nav(u.mustChangePassword ? '/account/password' : u.type === 'client' ? '/portal' : '/staff', { replace: true });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lg2">
      {/* Decoration only: dot grid and drifting colour blobs. */}
      <div className="lg-deco" aria-hidden="true">
        <span className="grid" />
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
      <div className="l">
        <div className="brand" style={{ padding: 0 }}>
          <span className="logo">C</span>
          <span>
            Careall
            <small>Foreign Employment Agency</small>
          </span>
        </div>
        <div>
          <span className="lg-chip">
            <Icon n="plane" size="sm" /> Ethiopia → Gulf recruitment
          </span>
          <h1>{portal === 'staff' ? 'Every candidate, every step, every birr.' : 'Choose, track and receive your candidates.'}</h1>
          <div className="ft2">
            <div>
              <Icon n="shield" /> Personal data and documents are encrypted
            </div>
            <div>
              <Icon n="plane" /> LMIS and processing tracked step by step
            </div>
            <div>
              <Icon n="book" /> {portal === 'staff' ? 'Full double-entry accounting' : 'Invoices and payments in one place'}
            </div>
          </div>
        </div>
        <small style={{ opacity: 0.7 }}>Addis Ababa · Ethiopia</small>
      </div>
      <div className="r">
        {/* Glass bubbles placed around the card, so the card has something to refract. */}
        <span className="bub u1" aria-hidden="true" />
        <span className="bub u2" aria-hidden="true" />
        <span className="bub u3" aria-hidden="true" />
        <form onSubmit={submit}>
          {/* The left panel (brand and tagline) is hidden on phones, so the card carries the brand there. */}
          <div className="brand lg-mb" style={{ padding: 0 }}>
            <span className="logo">C</span>
            <span>
              Careall
              <small>Foreign Employment Agency</small>
            </span>
          </div>
          <div>
            <h2 style={{ fontSize: 26, fontWeight: 800 }}>Sign in</h2>
            <p className="mut">{portal === 'staff' ? 'Careall staff workspace' : 'Client portal for recruitment agencies'}</p>
          </div>
          <Tabs
            value={portal}
            onChange={setPortal}
            items={[
              ['staff', 'Staff'],
              ['client', 'Client'],
            ]}
          />
          <Field label="Username">
            <input value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" autoCapitalize="none" required />
          </Field>
          <Field label="Password">
            <PasswordInput value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required />
          </Field>
          {err && (
            <div className="pill bd" style={{ padding: '10px 14px', borderRadius: 12, whiteSpace: 'normal' }}>
              {err}
            </div>
          )}
          <button className="btn p" type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="mut" style={{ fontSize: 12.5 }}>
            Forgot your password? Ask {portal === 'staff' ? 'the Careall super admin' : 'your organisation admin or Careall'} to reset it.
          </p>
          <div className="lg-sec">
            <Icon n="shield" size="sm" /> Encrypted connection
          </div>
        </form>
      </div>
    </div>
  );
}

export function ChangePassword() {
  const { user, setUser } = useAuth();
  const [cur, setCur] = useState('');
  const [nw, setNw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  if (!user) return <Navigate to="/login" replace />;
  const forced = user.mustChangePassword;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (nw !== again) return toast('The new passwords do not match', 'err');
    setBusy(true);
    try {
      const r = await post<{ accessToken: string; user: Profile }>('/auth/change-password', { currentPassword: cur, newPassword: nw });
      setToken(r.accessToken);
      setUser(r.user);
      toast('Password changed');
      nav(r.user.type === 'client' ? '/portal' : '/staff', { replace: true });
    } catch (e2) {
      toast((e2 as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <PageHead title={forced ? 'Set your password' : 'Change password'} sub={forced ? 'You signed in with a temporary password. Choose your own to continue.' : 'At least 10 characters, with letters and a number.'} />
        <Card>
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label={forced ? 'Temporary password' : 'Current password'}>
              <PasswordInput value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />
            </Field>
            <Field label="New password" hint="At least 10 characters, with letters and a number">
              <PasswordInput value={nw} onChange={(e) => setNw(e.target.value)} autoComplete="new-password" minLength={10} required />
            </Field>
            <Field label="Repeat new password">
              <PasswordInput value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
            </Field>
            <div className="acts">
              <button className="btn p" type="submit" disabled={busy}>
                Save password
              </button>
              {!forced && <Btn onClick={() => nav(-1)}>Cancel</Btn>}
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
