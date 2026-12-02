import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import gsap from 'gsap';
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ApiError, get } from '../lib/api';
import { label as lbl, tone } from '../lib/format';
import { Icon } from './icons';

// ---------- data hooks ----------

export function useQ<T = any>(key: QueryKey, path: string | null, query?: Record<string, string | number | boolean | null | undefined>) {
  return useQuery<T>({ queryKey: [...key, query ?? {}], queryFn: () => get<T>(path!, query), enabled: Boolean(path) });
}

/** Mutation with a success toast, error toast and cache refresh. */
export function useM<V = any, R = any>(fn: (v: V) => Promise<R>, opts: { ok?: string | ((r: R) => string); invalidate?: QueryKey[]; onDone?: (r: R) => void } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation<R, Error, V>({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const k of opts.invalidate ?? []) qc.invalidateQueries({ queryKey: k });
      if (opts.ok) toast(typeof opts.ok === 'function' ? opts.ok(r) : opts.ok);
      opts.onDone?.(r);
    },
    onError: (e) => toast(e.message, 'err'),
  });
}

export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || !e.errors) return {};
  return Object.fromEntries(e.errors.map((x) => [x.path, x.message]));
}

// ---------- toasts ----------

type Toast = { id: number; msg: string; kind: 'ok' | 'err' };
const ToastCtx = createContext<(msg: string, kind?: 'ok' | 'err') => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'err' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <ToastItem key={t.id} t={t} />
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

function ToastItem({ t }: { t: Toast }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => popIn(ref.current, 16), []);
  return (
    <div ref={ref} className="toast">
      <span className={`ci ${t.kind === 'ok' ? 'bg-g' : 'bg-r'}`}>
        <Icon n={t.kind === 'ok' ? 'check' : 'alert'} size="sm" />
      </span>
      <span>{t.msg}</span>
    </div>
  );
}

// ---------- motion ----------

/**
 * Slides an element in. Always animates TO full opacity and clears the inline styles at the end,
 * so a re-run (React StrictMode runs effects twice in development) can never leave it faded.
 */
function popIn(el: HTMLElement | null, y: number): () => void {
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined;
  const tw = gsap.fromTo(el, { y, opacity: 0 }, { y: 0, opacity: 1, duration: 0.25, ease: 'power2.out', clearProps: 'transform,opacity' });
  return () => {
    tw.kill();
    gsap.set(el, { clearProps: 'transform,opacity' });
  };
}

/** Small entrance animation for a page: children with [data-a] rise in, staggered. Respects reduced motion. */
export function useEnter(dep: unknown = null) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = ref.current.querySelectorAll('[data-a]');
    if (!els.length) return;
    const ctx = gsap.context(() => {
      gsap.from(els, { y: 14, opacity: 0, duration: 0.42, ease: 'power2.out', stagger: 0.045, clearProps: 'all' });
    }, ref);
    return () => ctx.revert();
  }, [dep]);
  return ref;
}

/** Counts a number up when it first appears. */
function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLElement>(null);
  const m = /^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/.exec(value);
  useEffect(() => {
    if (!m || !ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const target = Number(m[2].replace(/,/g, ''));
    const dec = (m[2].split('.')[1] ?? '').length;
    const o = { v: 0 };
    const tw = gsap.to(o, {
      v: target,
      duration: 0.9,
      ease: 'power2.out',
      onUpdate: () => {
        if (ref.current) ref.current.textContent = `${m[1]}${o.v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}${m[3]}`;
      },
    });
    return () => {
      tw.kill();
    };
  }, [value]);
  return <b ref={ref}>{value}</b>;
}

// ---------- building blocks ----------

export function PageHead({ title, sub, children, crumb }: { title: string; sub?: ReactNode; children?: ReactNode; crumb?: ReactNode }) {
  return (
    <div className="ph" data-a>
      <div>
        {crumb && <div className="crumb">{crumb}</div>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="acts">{children}</div>}
    </div>
  );
}

export function Card({ title, actions, children, flat, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; flat?: boolean; className?: string }) {
  return (
    <section className={`card ${flat ? 'flat' : ''} ${className}`} data-a>
      {(title || actions) && (
        <div className="hd">
          {typeof title === 'string' ? <h2>{title}</h2> : title}
          {actions && <div className="acts">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({ icon, tone: t, value, label, plain }: { icon: string; tone: string; value: string | number; label: string; plain?: boolean }) {
  return (
    <div className="kpi" data-a>
      <div className={`ci bg-${t}`}>
        <Icon n={icon} />
      </div>
      <div>
        {plain ? <b>{String(value)}</b> : <CountUp value={String(value)} />}
        <span>{label}</span>
      </div>
    </div>
  );
}

export function Pill({ s, children }: { s?: string | null; children?: ReactNode }) {
  return <span className={`pill ${tone(s)}`}>{children ?? lbl(s)}</span>;
}

export function Btn({ kind = '', icon, children, small, busy, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: string; icon?: string; small?: boolean; busy?: boolean }) {
  return (
    <button type="button" {...p} className={`btn ${kind} ${small ? 'sm' : ''} ${p.className ?? ''}`} disabled={p.disabled || busy}>
      {icon && <Icon n={busy ? 'refresh' : icon} size="sm" />}
      {children}
    </button>
  );
}

export function Spinner() {
  return <div className="spin" aria-label="Loading" />;
}

export function Empty({ icon = 'search', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon n={icon} size="lg" />
      <p style={{ fontWeight: 700, color: 'var(--ink)', marginTop: 8 }}>{title}</p>
      {children && <div style={{ marginTop: 6 }}>{children}</div>}
    </div>
  );
}

export function Loading({ q, children }: { q: { isLoading: boolean; error: unknown }; children: () => ReactNode }) {
  if (q.isLoading) return <Spinner />;
  if (q.error) return <Empty icon="alert" title="Could not load">{(q.error as Error).message}</Empty>;
  return <>{children()}</>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<[T, ReactNode]> }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, v]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {v}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Animate once on open (not on every parent re-render).
  useLayoutEffect(() => popIn(ref.current, 24), []);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`md ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mh">
          <h3>{title}</h3>
          <button type="button" className="iconb" onClick={onClose} aria-label="Close">
            <Icon n="x" />
          </button>
        </div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  );
}

/** Asks for a reason, then runs the action. Used for reject, void, release, reverse. */
export function ReasonModal({ title, label = 'Reason', action, kind = 'd', busy, onClose, onSubmit, children }: { title: string; label?: string; action: string; kind?: string; busy?: boolean; onClose: () => void; onSubmit: (reason: string) => void; children?: ReactNode }) {
  const [reason, setReason] = useState('');
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind={kind} busy={busy} disabled={!reason.trim()} onClick={() => onSubmit(reason.trim())}>
            {action}
          </Btn>
        </>
      }
    >
      {children}
      <Field label={label}>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}

/** Password input with a show/hide (eye) button. */
export function PasswordInput(p: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw">
      <input {...p} type={show ? 'text' : 'password'} />
      <button type="button" className="pw-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} title={show ? 'Hide password' : 'Show password'}>
        <Icon n={show ? 'eyeOff' : 'eye'} />
      </button>
    </div>
  );
}

export function Field({ label, error, children, hint, span }: { label: string; error?: string; children: ReactNode; hint?: string; span?: boolean }) {
  const auto = useId();
  // Link the label to a single input/select/textarea child so screen readers and clicks work.
  const single = isValidElement(children) && (['input', 'select', 'textarea'].includes(String(children.type)) || children.type === PasswordInput) ? (children as ReactElement<{ id?: string; 'aria-invalid'?: boolean }>) : null;
  const id = single?.props.id ?? auto;
  return (
    <div className={`f ${error ? 'err' : ''}`} style={span ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={single ? id : undefined}>{label}</label>
      {single ? cloneElement(single, { id, 'aria-invalid': error ? true : undefined }) : children}
      {hint && !error && <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>{hint}</div>}
      {error && <div className="ferr">{error}</div>}
    </div>
  );
}

/** Tiny form state: values, a setter per field, and server field errors. */
export function useForm<T extends Record<string, any>>(initial: T) {
  const [v, setV] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof T>(k: K) => (e: { target: { value: string; type?: string; checked?: boolean } } | T[K]) => {
    const val = e && typeof e === 'object' && 'target' in (e as object) ? ((e as { target: { type?: string; checked?: boolean; value: string } }).target.type === 'checkbox' ? (e as { target: { checked: boolean } }).target.checked : (e as { target: { value: string } }).target.value) : e;
    setV((x) => ({ ...x, [k]: val }));
  };
  return { v, setV, set, errors, setErrors, fail: (e: unknown) => setErrors(fieldErrors(e)) };
}

export function Select({ value, onChange, options, placeholder, ...p }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; placeholder?: string } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'>) {
  return (
    <select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="search">
      <Icon n="search" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/** Debounced value for search boxes. */
export function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

// ---------- charts ----------

export const PALETTE = ['#4338CA', '#06B6D4', '#059669', '#F59E0B', '#E11D48', '#7C3AED', '#2563EB', '#0D9488', '#C026D3', '#64748B'];

export function Donut({ data, empty = 'No data yet' }: { data: Array<{ name: string; value: number }>; empty?: string }) {
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((a, b) => a + b.value, 0);
  if (!total) return <Empty icon="pie" title={empty} />;
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ width: 170, height: 170, flex: 'none', position: 'relative' }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive>
              {rows.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', pointerEvents: 'none' }}>
          <b style={{ fontSize: 20 }}>{total}</b>
          <span className="mut" style={{ fontSize: 11 }}>total</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, minWidth: 150, flex: 1 }}>
        {rows.map((d, i) => (
          <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <i style={{ width: 11, height: 11, borderRadius: 4, background: PALETTE[i % PALETTE.length], flex: 'none' }} />
            {d.name}
            <b style={{ marginLeft: 'auto' }}>{d.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
