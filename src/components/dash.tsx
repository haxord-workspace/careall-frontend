import { useState, type ReactNode } from 'react';
import { Icon } from './icons';

// Dashboard building blocks shared by the staff dashboard and the client portal home. Styles: the .pd-* rules in styles.css.

/** "+2 vs last month" in green, red or grey. */
export function Delta({ now, before }: { now: number; before: number }) {
  const d = now - before;
  return <span className={`pd-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? '+' : ''}{d}</span>;
}

export function Tile({ value, label: text, children, icon, tone = 'blue' }: { value: number | string; label: string; children?: ReactNode; anchor?: boolean; icon?: string; tone?: 'blue' | 'green' | 'violet' | 'orange' }) {
  return (
    <div className={`pd-tile tone-${tone}`} data-a>
      {icon && <span className="pd-tile-ic"><Icon n={icon} /></span>}
      <div className="pd-tile-body">
        <span className="pd-tile-label">{text}</span>
        <b className="pd-tile-num">{value}</b>
        {children && <div className="pd-tile-note">{children}</div>}
      </div>
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Selections or departures per month for the last six months, as rounded bars. */
export function MonthBars({ trend, title = 'Last 6 months' }: { trend: Array<{ month: string; selected: number; departed: number }>; title?: string }) {
  const [k, setK] = useState<'selected' | 'departed'>('selected');
  const max = Math.max(1, ...trend.map((m) => m[k]));
  const total = trend.reduce((n, m) => n + m[k], 0);
  return (
    <div className="card pd-chart" data-a>
      <div className="pd-chart-head">
        <h3>{title}</h3>
        <div className="pd-seg" role="tablist">
          {(['selected', 'departed'] as const).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={k === x} className={k === x ? 'on' : ''} onClick={() => setK(x)}>{x === 'selected' ? 'Selected' : 'Departed'}</button>
          ))}
        </div>
      </div>
      <div className="pd-chart-body">
        <div className="pd-bars" style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
          {trend.map((m) => (
            <div key={m.month} className="pd-bar">
              <span className="pd-bar-val">{m[k]}</span>
              <div className="pd-bar-track"><span style={{ height: `${Math.max(4, (m[k] / max) * 100)}%` }} className={m[k] === max && m[k] > 0 ? 'top' : ''} /></div>
              <span className="pd-bar-m">{MONTHS[Number(m.month.slice(5, 7)) - 1]}</span>
            </div>
          ))}
        </div>
        <div className="pd-chart-sum"><span className="pd-chart-ic"><Icon n="barChart" size="sm" /></span><b>{total}</b><span>{k === 'selected' ? 'candidates selected' : 'candidates departed'} in {trend.length} months</span></div>
      </div>
    </div>
  );
}

/** One row per item with its count and a bar for its share of the total. Rows with no count are left out unless `zeros` is set. */
export function FlowBars({ rows, totalLabel, zeros, empty = 'Nothing yet' }: { rows: Array<{ key: string; name: string; count: number }>; totalLabel?: string; zeros?: boolean; empty?: string }) {
  const shown = zeros ? rows : rows.filter((r) => r.count > 0);
  const total = rows.reduce((n, r) => n + r.count, 0);
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (total === 0) return <p className="mut" style={{ margin: 0 }}>{empty}</p>;
  return (
    <div className="pd-flow">
      {shown.map((x) => (
        <div key={x.key} className="pd-flow-row">
          <div className="pd-flow-top"><span><i />{x.name}</span><b>{x.count}</b></div>
          <div className="pd-flow-bar"><span style={{ width: `${x.count ? Math.max(4, (x.count / max) * 100) : 0}%` }} /></div>
        </div>
      ))}
      {totalLabel && <div className="pd-flow-total"><span>{totalLabel}</span><b>{total}</b></div>}
    </div>
  );
}

/** Dashboard page header: greeting, a context line with today's date, and actions on the right. */
export function DashHead({ name, context, children, wave }: { name?: string; context?: ReactNode; children?: ReactNode; wave?: boolean }) {
  const now = new Date();
  const hour = now.getHours();
  const today = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <header className="ph" data-a>
      <div className="ph-text">
        <h1>Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}{name ? `, ${name}` : ''}{wave ? <span className="ph-wave" aria-hidden="true"> 👋</span> : null}</h1>
        <p>
          <span>{today}</span>
          {context ? <><span className="ph-dot" aria-hidden="true">·</span>{context}</> : null}
        </p>
      </div>
      {children && <div className="ph-acts">{children}</div>}
    </header>
  );
}
