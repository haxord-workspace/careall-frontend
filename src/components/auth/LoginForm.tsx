import { useId, useState, type FormEvent } from 'react';
import { Icon } from '../icons';
import { RoleSwitch, type PortalRole } from './RoleSwitch';

interface LoginFormProps {
  portal: PortalRole;
  onPortalChange: (next: PortalRole) => void;
  username: string;
  onUsernameChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  error: string | null;
  busy: boolean;
  onSubmit: (e: FormEvent) => void;
}

export function LoginForm({
  portal,
  onPortalChange,
  username,
  onUsernameChange,
  password,
  onPasswordChange,
  error,
  busy,
  onSubmit,
}: LoginFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();

  return (
    <form
      onSubmit={onSubmit}
      className="login-rise mx-auto w-full max-w-[460px] rounded-3xl border border-border bg-card p-5 shadow-[0_10px_40px_-12px_rgba(15,23,42,0.12)] sm:p-6 md:max-w-lg lg:mx-0 lg:max-w-[460px] lg:justify-self-end lg:p-6 lg:[@media(min-height:900px)]:p-7 [@media(max-height:760px)]:p-5 dark:shadow-none"
    >
      <div className="space-y-4">
        {/* Card header */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-5 rounded-full bg-accent-gold" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
              Careall Workspace
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-text [@media(max-height:760px)]:text-xl">
            Sign in
          </h2>
          <p className="text-sm text-muted">
            {portal === 'staff'
              ? 'Careall staff workspace'
              : 'Client portal for recruitment agencies'}
          </p>
        </div>

        {/* Role segmented switch */}
        <RoleSwitch value={portal} onChange={onPortalChange} />

        {/* Username */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={usernameId} className="text-sm font-medium text-text">
            Username
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <Icon n="user" size="sm" />
            </span>
            <input
              id={usernameId}
              value={username}
              onChange={(e) => onUsernameChange(e.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              autoCapitalize="none"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className="login-input h-11 w-full rounded-xl border border-border bg-login-bg pl-10 pr-4 text-base text-text outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted/70 focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 sm:text-sm [@media(max-height:760px)]:h-10 dark:bg-surface-2"
            />
          </div>
        </div>

        {/* Password */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={passwordId} className="text-sm font-medium text-text">
            Password
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <Icon n="lock" size="sm" />
            </span>
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className="login-input h-11 w-full rounded-xl border border-border bg-login-bg pl-10 pr-12 text-base text-text outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted/70 focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 sm:text-sm [@media(max-height:760px)]:h-10 dark:bg-surface-2"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              title={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-border/50 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon n={showPassword ? 'eyeOff' : 'eye'} size="sm" />
            </button>
          </div>
        </div>

        {/* API error alert */}
        {error && (
          <div
            id={errorId}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            <Icon n="alert" size="sm" className="mt-0.5 flex-none" />
            <span>{error}</span>
          </div>
        )}

        {/* Submit button */}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-65 sm:text-sm dark:bg-primary-hover dark:hover:bg-primary"
        >
          {busy ? (
            <>
              <Icon n="loader" size="sm" className="animate-spin motion-reduce:animate-none" />
              <span>Signing in…</span>
            </>
          ) : (
            <>
              <span>Sign in</span>
              <Icon n="arrowRight" size="sm" />
            </>
          )}
        </button>

        {/* Forgot password */}
        <p className="text-xs leading-relaxed text-muted">
          Forgot your password? Ask{' '}
          {portal === 'staff'
            ? 'the Careall super admin'
            : 'your organisation admin or Careall'}{' '}
          to reset it.
        </p>

        {/* Footer */}
        <div className="flex items-center justify-center gap-2 border-t border-border pt-4 text-xs font-semibold text-muted">
          <Icon n="shield" size="sm" className="text-primary" />
          <span>Encrypted connection</span>
        </div>
      </div>
    </form>
  );
}
