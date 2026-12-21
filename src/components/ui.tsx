import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import gsap from 'gsap';
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ApiError, get } from '../lib/api';
import { useChartColors } from '../lib/chartColors';
import { label as lbl, tone } from '../lib/format';
import { Icon } from './icons';

// ---------- data hooks ----------

export function useQ<T = any>(key: QueryKey, path: string | null, query?: Record<string, string | number | boolean | null | undefined>) {
  return useQuery<T>({ queryKey: [...key, query ?? {}], queryFn: () => get<T>(path!, query), enabled: Boolean(path) });
}

/**
 * One page of a list paged by the API (`limit`/`offset` in, `{ total, items }` out), plus the pager to show under it.
 * Goes back to page 1 whenever the filters in `query` change, and keeps the old page on screen while the next loads.
 */
export function usePagedQ<T, X extends object = object>(key: QueryKey, path: string | null, query: Record<string, string | number | boolean | null | undefined> = {}, initialSize = 25) {
  const filters = JSON.stringify(query);
  const [st, setSt] = useState({ filters, page: 0 });
  const [size, setSize] = useState(initialSize);
  const page = st.filters === filters ? st.page : 0;
  const setPage = (p: number) => setSt({ filters, page: p });
  const q = useQuery<{ total: number; items: T[] } & X>({
    queryKey: [...key, 'page', query, page, size],
    queryFn: () => get(path!, { ...query, limit: size, offset: page * size }),
    enabled: Boolean(path),
    placeholderData: keepPreviousData,
  });
  const pager = q.data ? <Pager page={page} size={size} total={q.data.total} onPage={setPage} onSize={(s) => (setSize(s), setPage(0))} /> : null;
  return { q, pager };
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
      // Clear only what the animation set. 'all' would also wipe the element's own inline style
      // (for example a header's display: flex), so layouts fell apart once the animation ended.
      gsap.from(els, { y: 14, opacity: 0, duration: 0.42, ease: 'power2.out', stagger: 0.045, clearProps: 'transform,opacity,visibility' });
    }, ref);
    return () => ctx.revert();
  }, [dep]);
  return ref;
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

/** A figure card. Numbers show as they are (no counting-up animation anywhere). `tone` colours the icon (amber or red for warnings). */
export function Kpi({ icon, tone: t, value, label }: { icon: string; tone?: string; value: string | number; label: string; plain?: boolean }) {
  return (
    <div className="kpi" data-a>
      <div className={`ci ${t ? `bg-${t}` : ''}`}>
        <Icon n={icon} />
      </div>
      <div style={{ minWidth: 0 }}>
        <b>{String(value)}</b>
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
      <div className="empty-ic">
        <Icon n={icon} size="lg" />
      </div>
      <p style={{ fontWeight: 600, color: 'var(--text)', marginTop: 10 }}>{title}</p>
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

/** yyyy-mm-dd to dd/mm/yyyy. */
const toDmy = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
/** dd/mm/yyyy to yyyy-mm-dd, or null when it is not a real date. */
function fromDmy(t: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
/** Keeps typing in the dd/mm/yyyy shape, adding the slashes as the digits come in. */
function maskDmy(raw: string): string {
  const seg = ['', '', ''];
  let i = 0;
  for (const c of raw) {
    if (c === '/') {
      if (seg[i] && i < 2) i++;
    } else if (/\d/.test(c)) {
      if (i < 2 && seg[i].length === 2) i++;
      if (seg[i].length < (i === 2 ? 4 : 2)) seg[i] += c;
    }
  }
  return seg[0] + (i >= 1 ? `/${seg[1]}` : '') + (i >= 2 ? `/${seg[2]}` : '');
}

type DateInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & {
  /** yyyy-mm-dd, or '' when empty. */
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
};

/**
 * Date box that always reads and types as dd/mm/yyyy. The browser's own date box follows the computer's
 * language settings (mm/dd/yyyy on US English), so it is only used for the calendar picker.
 * The value in and out stays yyyy-mm-dd, as the API expects.
 */
export function DateInput({ value, onChange, min, max, className, style, disabled, ...rest }: DateInputProps) {
  const [text, setText] = useState(() => toDmy(value));
  const [bad, setBad] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Follow changes made from outside (form reset, picker, defaults) without fighting the user's typing.
    if ((fromDmy(text) ?? '') !== (value ?? '')) {
      setText(toDmy(value));
      setBad(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const inRange = (iso: string) => (!min || iso >= min) && (!max || iso <= max);
  const type = (raw: string) => {
    const t = maskDmy(raw);
    setText(t);
    setBad(false);
    if (!t) return onChange({ target: { value: '' } });
    const iso = fromDmy(t);
    if (iso && inRange(iso)) onChange({ target: { value: iso } });
  };
  const openPicker = () => {
    const el = pick.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };
  return (
    <div className="dti" style={{ display: className?.includes('inp') ? 'inline-block' : 'block' }}>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        autoComplete="off"
        className={className}
        style={style}
        disabled={disabled}
        value={text}
        aria-invalid={bad || rest['aria-invalid'] ? true : undefined}
        onChange={(e) => type(e.target.value)}
        onBlur={(e) => {
          const iso = fromDmy(text);
          setBad(Boolean(text) && !(iso && inRange(iso)));
          rest.onBlur?.(e);
        }}
      />
      <button type="button" className="pw-eye" onClick={openPicker} disabled={disabled} aria-label="Pick a date" title="Pick a date" tabIndex={-1}>
        <Icon n="calendar" size="sm" />
      </button>
      <input
        ref={pick}
        type="date"
        className="dti-native"
        tabIndex={-1}
        aria-hidden="true"
        value={value || ''}
        min={min}
        max={max}
        onChange={(e) => {
          setText(toDmy(e.target.value));
          setBad(false);
          onChange({ target: { value: e.target.value } });
        }}
      />
      {bad && <div className="ferr">Enter a valid date as dd/mm/yyyy{min || max ? ` (${min ? `from ${toDmy(min)}` : ''}${min && max ? ' ' : ''}${max ? `up to ${toDmy(max)}` : ''})` : ''}</div>}
    </div>
  );
}

export function Field({ label, error, children, hint, span }: { label: string; error?: string; children: ReactNode; hint?: string; span?: boolean }) {
  const auto = useId();
  // Link the label to a single input/select/textarea child so screen readers and clicks work.
  const single = isValidElement(children) && (['input', 'select', 'textarea'].includes(String(children.type)) || children.type === PasswordInput || children.type === Select || children.type === DateInput) ?(children as ReactElement<{ id?: string; 'aria-invalid'?: boolean }>) : null;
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

type SelectOption = { value: string; label: string; hint?: string; icon?: ReactNode };

/**
 * Dropdown with a search box: click (or focus and type) to filter, arrow keys to move, Enter to pick, Esc to close.
 * The list floats above everything (fixed position), so dialogs and tables never cut it off.
 */
export function Select({
  value, onChange, options, placeholder, className, style, disabled, id, 'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, title,
}: {
  value: string; onChange: (v: string) => void; options: SelectOption[]; placeholder?: string;
  className?: string; style?: React.CSSProperties; disabled?: boolean; id?: string; 'aria-label'?: string; 'aria-invalid'?: boolean; title?: string;
}) {
  const all: SelectOption[] = placeholder !== undefined ? [{ value: '', label: placeholder }, ...options] : options;
  const current = all.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [box, setBox] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((o) => o.label.toLowerCase().includes(needle) || o.hint?.toLowerCase().includes(needle)) : all;

  const place = useCallback(() => {
    const r = input.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const up = below < 240 && r.top > below;
    const width = Math.min(Math.max(r.width, 280), window.innerWidth - 16);
    setBox({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: up ? r.top - 6 : r.bottom + 6, width, up });
  }, []);
  const show = () => {
    if (disabled || open) return;
    setQ('');
    setHi(Math.max(0, all.findIndex((o) => o.value === value)));
    place();
    setOpen(true);
  };
  const close = () => (setOpen(false), setQ(''));
  const pick = (o: SelectOption) => {
    close();
    if (o.value !== value) onChange(o.value);
  };

  useEffect(() => {
    if (!open) return;
    const onMove = (e: Event) => {
      if (list.current && e.target instanceof Node && list.current.contains(e.target)) return;
      place();
    };
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => (window.removeEventListener('scroll', onMove, true), window.removeEventListener('resize', onMove));
  }, [open, place]);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);

  // Closed: Up/Down move to the next field (lib/keynav); Enter, Space, Alt+Down or typing opens the list.
  // Open: Up/Down move through the options, Enter picks, Esc closes.
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowDown' && e.altKey) || e.key === 'F4') {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => Math.min(shown.length - 1, Math.max(0, h + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setHi(e.key === 'Home' ? 0 : shown.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[hi]) pick(shown[hi]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close();
  };

  return (
    <div className={`sel ${className?.includes('inp') ? 'sel-inline' : ''} ${open ? 'open' : ''} ${!open && current?.icon ? 'has-ic' : ''}`} style={style}>
      {!open && current?.icon && <span className="sel-ic">{current.icon}</span>}
      <input
        ref={input}
        id={id}
        className={className}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        title={title ?? current?.label}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        placeholder={open ? 'Type to search…' : current && current.value !== '' ? undefined : (placeholder ?? 'Select…')}
        value={open ? q : (current?.value === '' && placeholder !== undefined ? '' : current?.label ?? '')}
        onMouseDown={() => (open ? undefined : show())}
        onBlur={close}
        onChange={(e) => (setQ(e.target.value), setHi(0), open || show())}
        onKeyDown={onKey}
      />
      <Icon n="chev" size="sm" className="sel-cv" />
      {open && box && createPortal(
        <div
          ref={list}
          id={listId}
          role="listbox"
          className="sel-list"
          style={{ left: box.left, width: box.width, ...(box.up ? { bottom: window.innerHeight - box.top } : { top: box.top }) }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {shown.map((o, i) => (
            <div
              key={o.value || '__none'}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              className={`sel-it ${i === hi ? 'hi' : ''} ${o.value === value ? 'on' : ''} ${o.value === '' ? 'mut' : ''}`}
              onMouseEnter={() => setHi(i)}
              onClick={() => pick(o)}
            >
              <span className={o.icon ? 'sel-oi' : undefined}>{o.icon}{o.label}</span>
              {o.hint && <small>{o.hint}</small>}
            </div>
          ))}
          {shown.length === 0 && <div className="sel-empty">No match for “{q.trim()}”</div>}
        </div>,
        document.body,
      )}
    </div>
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

export function Donut({ data, empty = 'No data yet' }: { data: Array<{ name: string; value: number }>; empty?: string }) {
  const c = useChartColors();
  const rows = data.filter((d) => d.value > 0);
  const total = rows.reduce((a, b) => a + b.value, 0);
  if (!total) return <Empty icon="pie" title={empty} />;
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ width: 170, height: 170, flex: 'none', position: 'relative' }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none" isAnimationActive={false}>
              {rows.map((_, i) => (
                <Cell key={i} fill={c.chart[i % c.chart.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ backgroundColor: c.card, borderColor: c.border, color: c.text, borderRadius: 12 }} itemStyle={{ color: c.text }} />
          </PieChart>
        </ResponsiveContainer>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', pointerEvents: 'none' }}>
          <b style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>{total}</b>
          <span className="mut" style={{ fontSize: 11 }}>total</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, minWidth: 150, flex: 1 }}>
        {rows.map((d, i) => (
          <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <i style={{ width: 10, height: 10, borderRadius: 999, background: c.chart[i % c.chart.length], flex: 'none' }} />
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
            <b style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>{d.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- pagination ----------

/** Page-size choices shown under paged tables. */
const PAGE_SIZES = [10, 25, 50, 100];

/** Previous / next, the range shown, and a page-size picker. Hidden when everything fits on one page. */
export function Pager({ page, size, total, onPage, onSize }: { page: number; size: number; total: number; onPage: (p: number) => void; onSize?: (s: number) => void }) {
  if (total <= Math.min(size, PAGE_SIZES[0])) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total ? page * size + 1 : 0;
  const to = Math.min(total, (page + 1) * size);
  return (
    <div className="pager">
      <span className="mut">
        {from}–{to} of {total}
      </span>
      <div className="pager-b">
        <Btn small kind="ghost" icon="left" aria-label="First page" disabled={page === 0} onClick={() => onPage(0)} />
        <Btn small disabled={page === 0} onClick={() => onPage(page - 1)}>
          Previous
        </Btn>
        <span className="mut">
          Page {page + 1} of {pages}
        </span>
        <Btn small disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
          Next
        </Btn>
      </div>
      {onSize && (
        <label className="mut pager-s">
          Rows
          <select value={size} onChange={(e) => onSize(Number(e.target.value))} aria-label="Rows per page">
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/**
 * Splits a list into pages and renders the pager under it. Works inside render callbacks
 * (it is a component, not a hook): `<Paged items={rows}>{(page) => <table>…</table>}</Paged>`.
 * Goes back to page 1 when `resetKey` changes (for example a filter).
 */
export function Paged<T>({ items, size: initial = 25, resetKey, children }: { items: T[]; size?: number; resetKey?: unknown; children: (rows: T[]) => ReactNode }) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(initial);
  useEffect(() => setPage(0), [resetKey]);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(page, pages - 1);
  return (
    <>
      {children(items.slice(p * size, (p + 1) * size))}
      <Pager page={p} size={size} total={items.length} onPage={setPage} onSize={(s) => (setSize(s), setPage(0))} />
    </>
  );
}

/** One page from `usePagedQ` and its pager: the server-paged twin of `Paged`. */
export function PageOf<T>({ rows, pager, children }: { rows: T[]; pager: ReactNode; children: (rows: T[]) => ReactNode }) {
  return (
    <>
      {children(rows)}
      {pager}
    </>
  );
}

/**
 * Shows the first `step` rows and a "Show more" button, for running-balance lists (ledger statements, day book)
 * where splitting into pages would hide how the balance was reached.
 */
export function ShowMore<T>({ items, step = 100, resetKey, children }: { items: T[]; step?: number; resetKey?: unknown; children: (rows: T[]) => ReactNode }) {
  const [n, setN] = useState(step);
  useEffect(() => setN(step), [resetKey, step]);
  return (
    <>
      {children(items.slice(0, n))}
      {items.length > n && (
        <div className="pager" style={{ justifyContent: 'center' }}>
          <span className="mut">
            Showing {n} of {items.length}
          </span>
          <Btn small onClick={() => setN(n + step)}>
            Show {Math.min(step, items.length - n)} more
          </Btn>
          <Btn small kind="ghost" onClick={() => setN(items.length)}>
            Show all
          </Btn>
        </div>
      )}
    </>
  );
}
