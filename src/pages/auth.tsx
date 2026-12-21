import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { AuthLayout } from '../components/auth/AuthLayout';
import { BrandPanel } from '../components/auth/BrandPanel';
import { LoginForm } from '../components/auth/LoginForm';
import { Btn, Card, Field, PageHead, PasswordInput, useToast } from '../components/ui';
import { post, setToken } from '../lib/api';
import { useAuth, type Profile } from '../lib/auth';

export function Login() {
  const [sp] = useSearchParams();
  const [portal, setPortal] = useState<'staff' | 'client'>(sp.get('portal') === 'staff' ? 'staff' : 'client');
  useEffect(() => {
    setPortal(sp.get('portal') === 'staff' ? 'staff' : 'client');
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
    <AuthLayout
      brandPanel={<BrandPanel portal={portal} />}
      formCard={
        <LoginForm
          portal={portal}
          onPortalChange={setPortal}
          username={username}
          onUsernameChange={setU}
          password={password}
          onPasswordChange={setP}
          error={err}
          busy={busy}
          onSubmit={submit}
        />
      }
    />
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
