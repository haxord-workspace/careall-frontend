import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { post } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/format';
import { applyUpdate, installApp, isIos, isStandalone, usePwa } from '../lib/pwa';
import { Avatar } from './files';
import { Icon } from './icons';
import { ThemeToggle } from './ThemeToggle';
import { Btn, Modal, useQ } from './ui';

interface NavItem {
  label: string;
  icon: string;
  tone: string;
  to?: string;
  /** Count key when it differs from `to` (the badges API is keyed by page path). */
  badge?: string;
  perm?: string;
  /** Sits at the bottom of the sidebar (Settings). */
  bottom?: boolean;
  children?: Array<{ label: string; to: string; perm?: string; action?: 'view' | 'create' | 'edit' | 'approve' }>;
}

export const STAFF_NAV: NavItem[] = [
  { label: 'Dashboard', icon: 'home', tone: 'bg-p', to: '/staff' },
  {
    label: 'Candidates', icon: 'users', tone: 'bg-c', perm: 'candidates',
    children: [
      { label: 'All candidates', to: '/staff/candidates' },
      { label: 'Add candidate', to: '/staff/candidates/new', perm: 'candidates', action: 'create' },
      { label: 'Private requests', to: '/staff/private-requests' },
      { label: 'CV templates', to: '/staff/cv-templates' },
    ],
  },
  { label: 'Agents', icon: 'briefcase', tone: 'bg-a', to: '/staff/agents', perm: 'agents' },
  {
    label: 'Processing', icon: 'plane', tone: 'bg-v', perm: 'lmis',
    children: [
      { label: 'LMIS board', to: '/staff/processing' },
      { label: 'Candidate costs', to: '/staff/costs', perm: 'costs' },
      { label: 'Guarantee cases', to: '/staff/guarantee' },
    ],
  },
  { label: 'Clients', icon: 'building', tone: 'bg-g', to: '/staff/clients', perm: 'clients' },
  { label: 'Invoices', icon: 'doc', tone: 'bg-a', to: '/staff/accounting/invoices', perm: 'invoices' },
  // Accounting is its own section: opening it swaps the sidebar for ACCOUNTING_NAV.
  { label: 'Accounting', icon: 'book', tone: 'bg-r', to: '/staff/accounting/day-book', badge: '/staff/accounting/vouchers', perm: 'accounting' },
  {
    label: 'Settings', icon: 'gear', tone: 'bg-v', perm: 'settings', bottom: true,
    children: [
      { label: 'Company and tax', to: '/staff/settings' },
      { label: 'Countries and skills', to: '/staff/settings/lists' },
      { label: 'Users and roles', to: '/staff/settings/users', perm: 'users' },
      { label: 'Accounting periods', to: '/staff/settings/periods', perm: 'accounting' },
      { label: 'Editing locks', to: '/staff/settings/locks', perm: 'accounting' },
    ],
  },
];

/** Shown instead of STAFF_NAV on every /staff/accounting page. */
export const ACCOUNTING_NAV: NavItem[] = [
  { label: 'Day book', icon: 'book', tone: 'bg-r', to: '/staff/accounting/day-book' },
  {
    label: 'Sales', icon: 'doc', tone: 'bg-a', perm: 'invoices',
    children: [
      { label: 'Invoices', to: '/staff/accounting/invoices' },
      { label: 'Quotations and proforma', to: '/staff/accounting/quotations' },
      { label: 'Recurring invoices', to: '/staff/accounting/recurring' },
      { label: 'Advances', to: '/staff/accounting/advances' },
    ],
  },
  {
    label: 'Vouchers', icon: 'doc', tone: 'bg-a', perm: 'accounting',
    children: [
      { label: 'All vouchers', to: '/staff/accounting/vouchers' },
      { label: 'Receipts', to: '/staff/accounting/vouchers?group=receipt' },
      { label: 'Payments', to: '/staff/accounting/vouchers?group=payment' },
      { label: 'Contra', to: '/staff/accounting/vouchers?group=contra' },
      { label: 'Journal', to: '/staff/accounting/vouchers?group=journal' },
      { label: 'Multiple entry', to: '/staff/accounting/vouchers/bulk', perm: 'accounting', action: 'create' },
    ],
  },
  { label: 'Cash', icon: 'money', tone: 'bg-g', to: '/staff/accounting/cash' },
  { label: 'Bank', icon: 'bank', tone: 'bg-c', to: '/staff/accounting/bank' },
  { label: 'Ledgers', icon: 'clip', tone: 'bg-c', to: '/staff/accounting/ledgers' },
  { label: 'Unders', icon: 'tag', tone: 'bg-a', to: '/staff/accounting/unders', perm: 'accounting' },
  { label: 'Cost centres', icon: 'tag', tone: 'bg-a', to: '/staff/accounting/cost-centres', perm: 'accounting' },
  { label: 'Bank reconciliation', icon: 'check', tone: 'bg-p', to: '/staff/accounting/reconciliation' },
  { label: 'Financial years', icon: 'lock', tone: 'bg-v', to: '/staff/accounting/years', perm: 'accounting' },
  {
    label: 'Reports', icon: 'chart', tone: 'bg-c', perm: 'accounting',
    children: [
      { label: 'Trial balance', to: '/staff/accounting/reports/trial-balance' },
      { label: 'Profit and loss', to: '/staff/accounting/reports/profit-loss' },
      { label: 'Balance sheet', to: '/staff/accounting/reports/balance-sheet' },
      { label: 'Cash flow', to: '/staff/accounting/reports/cash-flow' },
      { label: 'Candidate-wise', to: '/staff/accounting/reports/candidate-wise' },
      { label: 'Client-wise', to: '/staff/accounting/reports/client-wise' },
      { label: 'Sales', to: '/staff/accounting/reports/sales' },
      { label: 'VAT', to: '/staff/accounting/reports/vat' },
      { label: 'Receivables ageing', to: '/staff/accounting/reports/ageing' },
      { label: 'Payables', to: '/staff/accounting/reports/payables' },
      { label: 'Withholding tax', to: '/staff/accounting/reports/withholding' },
    ],
  },
];

export const PORTAL_NAV: NavItem[] = [
  { label: 'Home', icon: 'home', tone: 'bg-p', to: '/portal' },
  { label: 'Browse candidates', icon: 'users', tone: 'bg-c', to: '/portal/candidates' },
  { label: 'My selections', icon: 'clip', tone: 'bg-g', to: '/portal/selections' },
  { label: 'Invoices', icon: 'doc', tone: 'bg-a', to: '/portal/invoices' },
  { label: 'Private requests', icon: 'heart', tone: 'bg-r', to: '/portal/private-requests' },
  { label: 'CV template', icon: 'image', tone: 'bg-v', to: '/portal/cv-template' },
  { label: 'Team', icon: 'user', tone: 'bg-c', to: '/portal/team' },
];

const STAFF_TABS = [
  { label: 'Home', icon: 'home', to: '/staff' },
  { label: 'Candidates', icon: 'users', to: '/staff/candidates', perm: 'candidates' },
  { label: 'Processing', icon: 'plane', to: '/staff/processing', perm: 'lmis' },
  { label: 'Accounts', icon: 'book', to: '/staff/accounting/day-book', perm: 'accounting' },
];
const PORTAL_TABS = [
  { label: 'Home', icon: 'home', to: '/portal' },
  { label: 'Browse', icon: 'users', to: '/portal/candidates' },
  { label: 'Selections', icon: 'clip', to: '/portal/selections' },
  { label: 'Invoices', icon: 'doc', to: '/portal/invoices' },
];

/** Pages whose count means "new since you last opened it": opening the page clears it. */
const SEEN_KEYS = ['/staff/processing', '/portal/invoices', '/portal/selections', '/portal/private-requests'];

/** Small count bubble for the sidebar and tab bar. */
function Count({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="nbadge" aria-label={`${n} new`}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

function Sidebar({ items, open, onNav, portal, section, rail, badges, closeBtnRef }: { items: NavItem[]; open: boolean; onNav: () => void; portal: boolean; section?: string; rail: boolean; badges: Record<string, number>; closeBtnRef: RefObject<HTMLButtonElement | null> }) {
  const countOf = (key?: string) => (key ? (badges[key] ?? 0) : 0);
  const { can, user, logout } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const here = loc.pathname + loc.search;
  const isOn = (to: string) => (to.includes('?') ? here === to : loc.pathname === to.split('?')[0] && !loc.search.includes('group='));
  const [exp, setExp] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const m: Record<string, boolean> = {};
    // Open only the menu that holds the page you are on; every other menu opens when you click it.
    for (const i of items) if (i.children?.some((c) => loc.pathname.startsWith(c.to.split('?')[0]))) m[i.label] = true;
    setExp(m);
  }, [loc.pathname, section]);
  // Icon rail (desktop, collapsed): a section's sub-links open in a flyout beside it.
  const [fly, setFly] = useState<{ label: string; top: number } | null>(null);
  useEffect(() => setFly(null), [loc.pathname, rail]);
  // Keep public/branding query warm for settings/CVs; sidebar always renders the official transparent Careall brand mark.
  useQ<{ name: string; logoUrl: string | null }>(['branding'], '/public/branding');
  const settingsItem = items.find((i) => i.label === 'Settings');
  const middleItems = items.filter((i) => i.label !== 'Settings');
  const renderItem = (i: NavItem, inFoot = false) =>
    i.children ? (
      <div
        key={i.label}
        onMouseEnter={rail ? (e) => setFly({ label: i.label, top: e.currentTarget.getBoundingClientRect().top }) : undefined}
        onMouseLeave={rail ? () => setFly(null) : undefined}
      >
        <button
          type="button"
          className={`nv ${i.children.some((c) => isOn(c.to)) ? 'has-active' : ''} ${rail && i.children.some((c) => loc.pathname.startsWith(c.to.split('?')[0])) ? 'on' : ''}`}
          title={rail ? i.label : undefined}
          aria-expanded={rail ? fly?.label === i.label : Boolean(exp[i.label])}
          onClick={(e) =>
            rail
              ? setFly((f) => (f?.label === i.label ? null : { label: i.label, top: e.currentTarget.getBoundingClientRect().top }))
              : setExp((x) => ({ ...x, [i.label]: !x[i.label] }))
          }
        >
          <span className="ch">
            <Icon n={i.icon} size="sm" />
          </span>
          <span className="nvl">{i.label}</span>
          <Count n={i.children.filter((c) => !c.perm || can(c.perm, c.action ?? 'view')).reduce((a, c) => a + countOf(c.to), 0)} />
          <Icon n="chev" size="sm" className="cvx" />
        </button>
        {(rail ? fly?.label === i.label : exp[i.label]) && (
          <div
            className={rail ? 'sub fly' : `sub ${inFoot ? 'side-foot-scroll' : ''}`}
            style={rail ? { top: fly!.top } : undefined}
          >
            {rail && <b className="fly-h">{i.label}</b>}
            {i.children
              .filter((c) => !c.perm || can(c.perm, c.action ?? 'view'))
              .map((c) => {
                const active = isOn(c.to);
                return (
                  <Link
                    key={c.to}
                    to={c.to}
                    className={active ? 'on' : ''}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNav}
                  >
                    <span className="sub-dot" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    <Count n={countOf(c.to)} />
                  </Link>
                );
              })}
          </div>
        )}
      </div>
    ) : (
      <NavLink
        key={i.to}
        to={i.to!}
        end
        className={({ isActive }) => `nv ${isActive ? 'on' : ''}`}
        onClick={onNav}
        title={rail ? i.label : undefined}
      >
        <span className="ch">
          <Icon n={i.icon} size="sm" />
        </span>
        <span className="nvl">{i.label}</span>
        <Count n={countOf(i.badge ?? i.to)} />
      </NavLink>
    );

  return (
    <aside className={`side ${open ? 'open' : ''}`} aria-label="Main navigation">
      <div className="side-head">
        <div className="brand">
          <img
            src="/careall-logo.png"
            alt="Careall"
            width={1024}
            height={792}
            decoding="async"
            className="side-logo-img select-none"
          />
          <span>
            Careall
            <small>{portal ? (user?.organisation?.shortName ?? 'Client portal') : (section ?? 'Staff workspace')}</small>
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            className="drawer-close"
            aria-label="Close menu"
            onClick={onNav}
          >
            <Icon n="x" />
          </button>
        </div>
      </div>
      <nav className="side-nav" aria-label="Primary">
        {section && (
          <Link to="/staff" className="nv" onClick={onNav} title={rail ? 'Back to main menu' : undefined}>
            <span className="ch">
              <Icon n="left" size="sm" />
            </span>
            <span className="nvl">Back to main menu</span>
          </Link>
        )}
        {middleItems.filter((i) => !i.perm || can(i.perm)).map((i) => renderItem(i))}
      </nav>
      <div className="side-foot">
        {settingsItem && (!settingsItem.perm || can(settingsItem.perm)) && renderItem(settingsItem, true)}
        <button
          type="button"
          className="nv danger"
          title={rail ? 'Logout' : undefined}
          onClick={() => logout(portal ? '/login?portal=client' : '/login')}
        >
          <span className="ch">
            <Icon n="out" size="sm" />
          </span>
          <span className="nvl">Logout</span>
        </button>
      </div>
    </aside>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const q = useQ<Array<{ id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }>>(['notifications'], '/notifications');
  const unread = (q.data ?? []).filter((n) => !n.readAt).length;
  const nav = useNavigate();
  const { user } = useAuth();
  const all = user?.type === 'client' ? '/portal/notifications' : '/staff/notifications';
  const items = q.data ?? [];
  return (
    <div style={{ position: 'relative' }}>
      <button className="iconb" aria-label="Notifications" onClick={() => setOpen((o) => !o)}>
        <Icon n="bell" />
        {unread > 0 && <span className="badge">{unread}</span>}
      </button>
      {open && (
        <div className="dd" style={{ right: 0, top: 50 }} onMouseLeave={() => setOpen(false)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4>Notifications</h4>
            {unread > 0 && (
              <button className="btn sm ghost" onClick={() => post('/notifications/read-all').then(() => q.refetch())}>
                Mark all read
              </button>
            )}
            {items.length > 0 && (
              <button className="btn sm ghost" onClick={() => post('/notifications/clear', { readOnly: false }).then(() => q.refetch())}>
                Clear all
              </button>
            )}
          </div>
          {items.length === 0 && <div className="empty">Nothing new</div>}
          {items.slice(0, 8).map((n) => (
            <div
              key={n.id}
              className="it"
              onClick={() => {
                post(`/notifications/${n.id}/read`).then(() => q.refetch());
                setOpen(false);
                if (n.link) nav(n.link);
              }}
            >
              <span className={`av sm ${n.readAt ? '' : 'bg-p'}`} style={n.readAt ? { background: 'var(--surface-2)', color: 'var(--muted)' } : undefined}>
                <Icon n="bell" size="sm" />
              </span>
              <div>
                <b style={{ fontSize: 13 }}>{n.title}</b>
                {n.body && <div className="mut" style={{ fontSize: 12 }}>{n.body}</div>}
                <div className="mut" style={{ fontSize: 11 }}>{ago(n.createdAt)}</div>
              </div>
            </div>
          ))}
          <button
            className="btn sm ghost"
            style={{ width: '100%', justifyContent: 'center', marginTop: 6 }}
            onClick={() => {
              setOpen(false);
              nav(all);
            }}
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  );
}

/** "Install app": the browser's install dialog (Chrome, Edge, Android), or Add to Home Screen steps on iPhone and iPad. */
function useInstall() {
  const pwa = usePwa();
  const [iosHelp, setIosHelp] = useState(false);
  const standalone = isStandalone();
  const available = !standalone && (pwa.canInstall || isIos());
  const start = () => (pwa.canInstall ? installApp() : setIosHelp(true));
  const help = iosHelp && (
    <Modal title="Install Careall" onClose={() => setIosHelp(false)} footer={<Btn kind="p" onClick={() => setIosHelp(false)}>Done</Btn>}>
      <ol style={{ paddingLeft: 18, display: 'grid', gap: 8 }}>
        <li>Open Careall in <b>Safari</b>.</li>
        <li>Tap the <b>Share</b> button (the square with an arrow).</li>
        <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
      </ol>
      <p className="mut" style={{ marginTop: 10 }}>Careall then opens from your home screen like an app.</p>
    </Modal>
  );
  return { available, quick: pwa.canInstall && !standalone, start, help };
}

/** Shown when a new version was deployed: one click switches to it. */
export function UpdateBar() {
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div className="updbar" role="status">
      <span>A new version of Careall is ready.</span>
      <button type="button" onClick={applyUpdate}>Reload</button>
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const inst = useInstall();
  if (!user) return null;
  return (
    <div style={{ position: 'relative' }}>
      <button className="usr" onClick={() => setOpen((o) => !o)} aria-label="Account menu">
        <Avatar name={user.fullName} />
        <span className="nm" style={{ textAlign: 'left', lineHeight: 1.2 }}>
          <b style={{ display: 'block', fontSize: 13 }}>{user.fullName}</b>
          <span className="mut" style={{ fontSize: 11.5 }}>{user.role.name}</span>
        </span>
      </button>
      {open && (
        <div className="dd" style={{ right: 0, top: 50, width: 240 }} onMouseLeave={() => setOpen(false)}>
          <div className="it" onClick={() => nav('/account/password')}>
            <Icon n="lock" /> Change password
          </div>
          {inst.available && (
            <div className="it" onClick={() => (setOpen(false), inst.start())}>
              <Icon n="download" /> Install app
            </div>
          )}
          <div
            className="it"
            onClick={() => logout(user.type === 'client' ? '/login?portal=client' : '/login')}
          >
            <Icon n="out" /> Sign out
          </div>
        </div>
      )}
      {inst.help}
    </div>
  );
}

/** Top-bar install button (browsers with an install dialog only; iPhone users use the account menu). */
function InstallButton() {
  const inst = useInstall();
  if (!inst.quick) return null;
  return (
    <button type="button" className="iconb install-top" aria-label="Install app" title="Install Careall as an app" onClick={inst.start}>
      <Icon n="download" />
    </button>
  );
}

/**
 * Back: the previous page in this app when there is one, else one level up
 * (/staff/accounting/vouchers/123 → /staff/accounting/vouchers). Hidden on the home page.
 */
function BackButton({ home }: { home: string }) {
  const nav = useNavigate();
  const loc = useLocation();
  if (loc.pathname === home) return null;
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) return nav(-1);
    const parts = loc.pathname.split('/').filter(Boolean);
    parts.pop();
    const up = `/${parts.join('/')}`;
    nav(up.length > home.length ? up : home);
  };
  return (
    <button className="iconb back-b" aria-label="Back" title="Back (Alt + ←)" onClick={back}>
      <Icon n="left" />
    </button>
  );
}

function titleFor(items: NavItem[], path: string): string {
  for (const i of items) {
    if (i.to && (i.to === path || (i.to !== '/staff' && i.to !== '/portal' && path.startsWith(i.to)))) return i.label;
    for (const c of i.children ?? []) if (path.startsWith(c.to.split('?')[0])) return c.label;
  }
  return 'Careall';
}

export function Shell({ portal }: { portal: boolean }) {
  const [open, setOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  // Desktop: the sidebar can be hidden for more room. Only this UI flag is kept.
  const [hidden, setHidden] = useState(() => localStorage.getItem('careall.sidebar') === 'hidden');
  const toggleSide = () =>
    setHidden((h) => {
      localStorage.setItem('careall.sidebar', h ? 'shown' : 'hidden');
      return !h;
    });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSide();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const { can } = useAuth();
  const loc = useLocation();
  // Sidebar counts: refreshed every minute, on focus and on every page change.
  const qc = useQueryClient();
  const badges = useQ<Record<string, number>>(['badges'], '/badges');
  useEffect(() => {
    const t = window.setInterval(() => qc.invalidateQueries({ queryKey: ['badges'] }), 60_000);
    return () => window.clearInterval(t);
  }, [qc]);
  useEffect(() => {
    const key = SEEN_KEYS.find((k) => loc.pathname === k || loc.pathname.startsWith(`${k}/`));
    if (key) post('/badges/seen', { key }).then(() => qc.invalidateQueries({ queryKey: ['badges'] }), () => undefined);
    else qc.invalidateQueries({ queryKey: ['badges'] });
  }, [loc.pathname, qc]);
  const inAccounting = !portal && loc.pathname.startsWith('/staff/accounting');
  const items = portal ? PORTAL_NAV : inAccounting ? ACCOUNTING_NAV : STAFF_NAV;
  const tabs = (portal ? PORTAL_TABS : STAFF_TABS).filter((t) => !('perm' in t) || !t.perm || can(t.perm as string));
  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onResize = () => {
      if (mq.matches) setOpen(false);
    };
    mq.addEventListener('change', onResize);
    return () => mq.removeEventListener('change', onResize);
  }, []);
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuBtnRef.current?.focus();
    }
    if (!open) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className={`app${hidden ? ' side-off' : ''}`}>
      <Sidebar items={items} open={open} onNav={() => setOpen(false)} portal={portal} section={inAccounting ? 'Accounting' : undefined} rail={hidden} badges={badges.data ?? {}} closeBtnRef={closeBtnRef} />
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="main">
        <header className="top">
          <button ref={menuBtnRef} type="button" className="iconb menu-b" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <Icon n="menu" />
          </button>
          <button
            type="button"
            className="iconb side-t"
            aria-label={hidden ? 'Expand sidebar' : 'Collapse sidebar to icons'}
            aria-expanded={!hidden}
            title={`${hidden ? 'Expand' : 'Collapse'} sidebar (Ctrl + B)`}
            onClick={toggleSide}
          >
            <Icon n="menu" />
          </button>
          <BackButton home={portal ? '/portal' : '/staff'} />
          <span className="ttl">{titleFor(items, loc.pathname)}</span>
          <div style={{ flex: 1 }} />
          <ThemeToggle />
          <InstallButton />
          <Notifications />
          <UserMenu />
        </header>
        <main className="page">
          <div className="wrap">
            <Outlet />
          </div>
        </main>
      </div>
      <nav className="tabbar" aria-label="Quick navigation">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/staff' || t.to === '/portal'} className={({ isActive }) => (isActive ? 'on' : '')}>
            <span className="tb-ic">
              <Icon n={t.icon} />
              <Count n={badges.data?.[t.to] ?? 0} />
            </span>
            {t.label}
          </NavLink>
        ))}
        <button onClick={() => setOpen(true)}>
          <Icon n="more" />
          More
        </button>
      </nav>
    </div>
  );
}
