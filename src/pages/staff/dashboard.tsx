import { useState, type ReactNode } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link, useNavigate } from 'react-router';
import { DashHead, Delta, FlowBars } from '../../components/dash';
import { Flag } from '../../components/flag';
import { Icon } from '../../components/icons';
import { Card, Empty, Loading, Pill, useEnter, useQ } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useChartColors } from '../../lib/chartColors';
import { ago, date, grad, initials, label, money } from '../../lib/format';

interface Dash {
  candidates: { total: number; draft: number; published: number; rejected: number; private: number; addedThisMonth: number };
  placements: { selected: number; processing: number; departed: number; cancelled: number; departedThisMonth: number };
  pipeline: Array<{ code: string; name: string; n: number }>;
  lmis: Array<{ status: string; n: number }>;
  byClient: Array<{ org: string; n: number }>;
  clients: Array<{ id: string; name: string; country: string | null; iso: string | null; selected: number; processing: number; departed: number; thisMonth: number }>;
  countries: Array<{ name: string; iso: string; clients: number; selected: number; processing: number; departed: number; available: number }>;
  trend: Array<{ m: string; selected: number; departed: number }>;
  money: null | { incomeThisMonth: string; costsThisMonth: string; outstanding: string; overdue: string; overdueCount: number; cashBank: Array<{ name: string; kind: string; currency: string; balance: string }> };
  pending: { privateRequests: number; awaitingVisa: number; draftVouchers: number };
  expiring: Array<{ candidateId: string; refNo: string; fullName: string; document: string; expiresOn: string; expired: boolean }>;
  recent: Array<{ id: string; candidateId: string; refNo: string; fullName: string; message: string; at: string; actor: string | null }>;
}

export function Dashboard() {
  const q = useQ<Dash>(['dashboard'], '/dashboard');
  const { user, can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data);
  const [recentLimit, setRecentLimit] = useState(5);
  const c = useChartColors();
  return (
    <div ref={ref} className="pd sa pp" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <DashHead wave name={user?.fullName.split(' ')[0]} context="Candidates, processing and accounts at a glance">
        {can('accounting') && (
          <button type="button" className="btn" onClick={() => nav('/staff/accounting/day-book')}>
            <Icon n="book" size="sm" /> Day book
          </button>
        )}
        {can('lmis') && (
          <button type="button" className="btn" onClick={() => nav('/staff/processing')}>
            <Icon n="plane" size="sm" /> LMIS board
          </button>
        )}
        {can('candidates', 'create') && (
          <button type="button" className="btn p" onClick={() => nav('/staff/candidates/new')}>
            <Icon n="plus" size="sm" /> Add candidate
          </button>
        )}
      </DashHead>
      <Loading q={q}>
        {() => {
          const d = q.data!;
          const sel = d.trend.map((t) => t.selected);
          const dep = d.trend.map((t) => t.departed);
          const last = (xs: number[], i = 1) => xs[xs.length - i] ?? 0;
          const active = d.placements.selected + d.placements.processing;
          const clientMax = Math.max(1, ...d.clients.map((x) => x.selected + x.processing + x.departed));
          const countryMax = Math.max(1, ...d.countries.map((x) => x.selected + x.processing + x.departed));
          const yearSel = sel.reduce((a, b) => a + b, 0);
          const yearDep = dep.reduce((a, b) => a + b, 0);
          return (
            <>
              <div className="sa-kpis pp-tiles" data-a>
                <Stat icon="users" tone="blue" label="Active" value={active} spark={sel} note={<><b>{d.pending.awaitingVisa}</b> waiting for the visa</>} />
                <Stat icon="plane" tone="orange" label="Departed" value={d.placements.departedThisMonth} spark={dep} note={<><Delta now={last(dep)} before={last(dep, 2)} /> this month</>} />
                <Stat icon="user" tone="violet" label="Candidates" value={d.candidates.total} note={<><span className={`pd-delta ${d.candidates.addedThisMonth ? 'up' : ''}`}>+{d.candidates.addedThisMonth}</span> this month</>} />
                <Stat icon="globe" tone="teal" label="Published" value={d.candidates.published} note={`${d.candidates.draft} drafts · ${d.candidates.private} private`} />
                {d.money && <Stat icon="coins" tone="amber" label="Outstanding" value={money(d.money.outstanding)} note={d.money.overdueCount ? <span className="pd-delta down">{d.money.overdueCount} overdue</span> : <span className="pd-delta up">None overdue</span>} />}
                {d.money && <Stat icon="stack" tone="green" label="Income" value={money(d.money.incomeThisMonth)} note={`Costs ${money(d.money.costsThisMonth)} this month`} />}
              </div>

              <div className="g21">
                <section className="card sa-card" data-a>
                  <header className="sa-head">
                    <div>
                      <h3>Selections and departures</h3>
                      <p>Last 12 months</p>
                    </div>
                    <div className="sa-legend">
                      <span><i style={{ background: c.chart[0] }} />Selected <b>{yearSel}</b></span>
                      <span><i style={{ background: c.muted }} />Departed <b>{yearDep}</b></span>
                    </div>
                  </header>
                  <div className="sa-chart">
                    <ResponsiveContainer>
                      <AreaChart data={d.trend} margin={{ top: 8, left: -24, right: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="sa-sel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c.chart[0]} stopOpacity={0.28} /><stop offset="100%" stopColor={c.chart[0]} stopOpacity={0} /></linearGradient>
                          <linearGradient id="sa-dep" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c.muted} stopOpacity={0.12} /><stop offset="100%" stopColor={c.muted} stopOpacity={0} /></linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={c.border} strokeDasharray="3 4" />
                        <XAxis dataKey="m" tick={{ fontSize: 11, fill: c.muted }} axisLine={false} tickLine={false} tickFormatter={(m: string) => new Date(`${m}-01`).toLocaleString('en', { month: 'short' })} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.muted }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: c.card, borderColor: c.border, color: c.text, borderRadius: 12, fontSize: 12 }} labelFormatter={(m) => new Date(`${m}-01`).toLocaleString('en', { month: 'long', year: 'numeric' })} />
                        <Area type="monotone" dataKey="selected" name="Selected" stroke={c.chart[0]} strokeWidth={2.2} fill="url(#sa-sel)" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                        <Area type="monotone" dataKey="departed" name="Departed" stroke={c.muted} strokeWidth={1.8} strokeDasharray="4 3" fill="url(#sa-dep)" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
                <PipelineCard d={d} />
              </div>

              <div className="g21">
                <section className="card sa-card" data-a>
                  <header className="sa-head">
                    <div>
                      <h3>Clients</h3>
                      <p>{d.clients.length} clients · placements by state</p>
                    </div>
                    {can('clients') && <Link to="/staff/clients" className="btn sm s">All clients</Link>}
                  </header>
                  {d.clients.length === 0 ? (
                    <Empty icon="building" title="No clients yet" />
                  ) : (
                    <div className="sa-table-wrap">
                      <table className="sa-table">
                        <thead>
                          <tr><th>Client</th><th className="num">Selected</th><th className="num">In process</th><th className="num">Departed</th><th className="num">This month</th><th className="sa-share">Share</th></tr>
                        </thead>
                        <tbody>
                          {d.clients.slice(0, 8).map((x) => {
                            const total = x.selected + x.processing + x.departed;
                            return (
                              <tr key={x.id} onClick={() => can('clients') && nav(`/staff/clients/${x.id}`)}>
                                <td>
                                  <div className="sa-client">
                                    <span className={`av sm ${grad(x.name)}`}>{initials(x.name)}</span>
                                    <div style={{ minWidth: 0 }}>
                                      <b>{x.name}</b>
                                      {x.country && <span className="mut"><Flag iso={x.iso} /> {x.country}</span>}
                                    </div>
                                  </div>
                                </td>
                                <td className="num">{x.selected}</td>
                                <td className="num">{x.processing}</td>
                                <td className="num">{x.departed}</td>
                                <td className="num">{x.thisMonth ? <span className="pd-delta up">+{x.thisMonth}</span> : <span className="mut">0</span>}</td>
                                <td className="sa-share">
                                  <div className="sa-stack" title={`${x.selected} selected · ${x.processing} in process · ${x.departed} departed`}>
                                    <span className="s1" style={{ width: `${(x.selected / clientMax) * 100}%` }} />
                                    <span className="s2" style={{ width: `${(x.processing / clientMax) * 100}%` }} />
                                    <span className="s3" style={{ width: `${(x.departed / clientMax) * 100}%` }} />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="sa-key"><span><i className="s1" />Selected</span><span><i className="s2" />In process</span><span><i className="s3" />Departed</span></div>
                </section>
                <section className="card sa-card" data-a>
                  <header className="sa-head">
                    <div>
                      <h3>By country</h3>
                      <p>{d.countries.length} destinations · {d.clients.length} clients</p>
                    </div>
                  </header>
                  <div className="sa-countries">
                    {d.countries.map((x) => (
                      <div key={x.iso} className="sa-country">
                        <Flag iso={x.iso} size="lg" />
                        <div className="sa-country-main">
                          <div className="sa-country-top"><b>{x.name}</b><span className="mut">{x.clients} {x.clients === 1 ? 'client' : 'clients'}</span></div>
                          <div className="sa-country-nums">
                            <span><b>{x.selected + x.processing}</b> active</span>
                            <span><b>{x.departed}</b> departed</span>
                            <span><b>{x.available}</b> available</span>
                          </div>
                          <div className="sa-stack sm">
                            <span className="s1" style={{ width: `${(x.selected / countryMax) * 100}%` }} />
                            <span className="s2" style={{ width: `${(x.processing / countryMax) * 100}%` }} />
                            <span className="s3" style={{ width: `${(x.departed / countryMax) * 100}%` }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <div className="g3">
                <section className="card sa-card" data-a>
                  <header className="sa-head"><div><h3>Needs attention</h3><p>Things waiting on Careall</p></div></header>
                  <div className="sa-list">
                    {[
                      { n: d.pending.privateRequests, t: 'Private requests to decide', to: '/staff/private-requests', icon: 'heart', show: can('candidates') },
                      { n: d.pending.awaitingVisa, t: 'Selections waiting for the visa', to: '/staff/processing', icon: 'upload', show: can('lmis') },
                      { n: d.pending.draftVouchers, t: 'Draft vouchers not posted', to: '/staff/accounting/vouchers?status=draft', icon: 'book', show: can('accounting') },
                      { n: d.money?.overdueCount ?? 0, t: `Overdue invoices${d.money ? ` · ${money(d.money.overdue)}` : ''}`, to: '/staff/accounting/invoices?status=overdue', icon: 'alert', show: Boolean(d.money) },
                    ]
                      .filter((x) => x.show)
                      .map((x) => (
                        <Link key={x.t} to={x.to} className="sa-item">
                          <span className={`sa-ic ${x.n ? 'warn' : 'ok'}`}><Icon n={x.icon} size="sm" /></span>
                          <span className="sa-item-t">{x.t}</span>
                          <b className={x.n ? 'sa-n warn' : 'sa-n'}>{x.n}</b>
                        </Link>
                      ))}
                  </div>
                </section>
                <section className="card sa-card" data-a>
                  <header className="sa-head"><div><h3>Expiring documents</h3><p>Passports and documents running out</p></div></header>
                  {d.expiring.length === 0 ? (
                    <Empty icon="check" title="Nothing expiring soon" />
                  ) : (
                    <div className="sa-list">
                      {d.expiring.slice(0, 6).map((x) => (
                        <Link key={`${x.candidateId}${x.document}`} to={`/staff/candidates/${x.candidateId}`} className="sa-item">
                          <span className={`av sm ${grad(x.fullName)}`}>{initials(x.fullName)}</span>
                          <span className="sa-item-t"><b>{x.fullName}</b><span className="mut">{x.document}</span></span>
                          <Pill s={x.expired ? 'expired' : 'pending'}>{date(x.expiresOn)}</Pill>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
                {d.money ? (
                  <section className="card sa-card" data-a>
                    <header className="sa-head"><div><h3>Cash and bank</h3><p>Current balances</p></div><div className="acts"><Link to="/staff/accounting/cash" className="btn sm s">Cash</Link><Link to="/staff/accounting/bank" className="btn sm s">Bank</Link></div></header>
                    <div className="sa-list">
                      {d.money.cashBank.map((cb) => {
                        const neg = Number(cb.balance) < 0 || String(cb.balance).trim().startsWith('-');
                        return (
                          <div key={cb.name} className="sa-item">
                            <span className="sa-ic"><Icon n={cb.kind === 'cash' ? 'money' : 'bank'} size="sm" /></span>
                            <span className="sa-item-t">{cb.name}</span>
                            <b style={{ fontVariantNumeric: 'tabular-nums', color: neg ? 'var(--danger)' : undefined }}>{money(cb.balance, cb.currency)}</b>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : (
                  <section className="card sa-card" data-a>
                    <header className="sa-head"><div><h3>Candidates</h3><p>By status</p></div></header>
                    <FlowBars rows={[
                      { key: 'draft', name: 'Draft', count: d.candidates.draft },
                      { key: 'published', name: 'Published', count: d.candidates.published },
                      { key: 'departed', name: 'Departed', count: d.placements.departed },
                      { key: 'rejected', name: 'Rejected', count: d.candidates.rejected },
                    ]} />
                  </section>
                )}
              </div>

              <section className="card sa-card" data-a>
                <header className="sa-head"><div><h3>Recent activity</h3><p>Latest changes across candidates</p></div></header>
                {d.recent.length === 0 ? (
                  <Empty title="No activity yet" />
                ) : (
                  <div className="sa-timeline">
                    {d.recent.slice(0, recentLimit).map((r) => (
                      <Link key={r.id} to={`/staff/candidates/${r.candidateId}`} className="sa-tl">
                        <span className={`av sm ${grad(r.fullName)}`}>{initials(r.fullName)}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div><b>{r.fullName}</b> <span className="mut">· {r.refNo}</span></div>
                          <div className="mut" style={{ fontSize: 12.5 }}>{r.message}{r.actor ? ` · by ${r.actor}` : ''}</div>
                        </div>
                        <span className="mut" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{ago(r.at)}</span>
                      </Link>
                    ))}
                    {d.recent.length > 5 && (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, paddingTop: 10 }}>
                        {recentLimit < d.recent.length && <button type="button" className="btn sm s" onClick={() => setRecentLimit((n) => Math.min(d.recent.length, n + 5))}>{recentLimit === 5 ? 'View all activity' : 'Show more'}</button>}
                        {recentLimit > 5 && <button type="button" className="btn sm ghost" onClick={() => setRecentLimit(5)}>Show less</button>}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          );
        }}
      </Loading>
    </div>
  );
}

/** A compact stat: icon, label, value, a note, and an optional 12-month sparkline. */
function Stat({ label: text, value, note, spark, icon, tone }: { label: string; value: number | string; note?: ReactNode; spark?: number[]; icon: string; tone: string }) {
  const max = Math.max(1, ...(spark ?? [0]));
  const pts = (spark ?? []).map((v, i, a) => `${((i / Math.max(1, a.length - 1)) * 100).toFixed(1)},${(26 - (v / max) * 22).toFixed(1)}`);
  const id = `sp-${text.replace(/\W/g, '')}`;
  return (
    <div className={`pd-tile tone-${tone}`} data-a>
      <span className="pd-tile-ic"><Icon n={icon} /></span>
      <div className="pd-tile-body">
        <span className="pd-tile-label">{text}</span>
        <div className="pp-tile-row">
          <b className="pd-tile-num">{value}</b>
          {spark && spark.some((v) => v > 0) && (
            <svg className="sa-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".25" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient>
              </defs>
              <polygon points={`0,28 ${pts.join(' ')} 100,28`} fill={`url(#${id})`} />
              <polyline points={pts.join(' ')} className="l" />
            </svg>
          )}
        </div>
        {note && <div className="pd-tile-note">{note}</div>}
      </div>
    </div>
  );
}

/** Processing stages, with a switch to LMIS statuses. */
function PipelineCard({ d }: { d: Dash }) {
  const [tab, setTab] = useState<'stages' | 'lmis'>('stages');
  return (
    <section className="card sa-card" data-a>
      <header className="sa-head">
        <div>
          <h3>Pipeline</h3>
          <p>{tab === 'stages' ? 'Where active candidates are' : 'Latest LMIS status'}</p>
        </div>
        <div className="pd-seg" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'stages'} className={tab === 'stages' ? 'on' : ''} onClick={() => setTab('stages')}>Stages</button>
          <button type="button" role="tab" aria-selected={tab === 'lmis'} className={tab === 'lmis' ? 'on' : ''} onClick={() => setTab('lmis')}>LMIS</button>
        </div>
      </header>
      {tab === 'stages' ? (
        <FlowBars zeros rows={d.pipeline.filter((p) => !['departed', 'arrived'].includes(p.code)).map((p) => ({ key: p.code, name: p.name, count: p.n }))} totalLabel="In process" empty="No one in process" />
      ) : (
        <FlowBars rows={d.lmis.map((l) => ({ key: l.status, name: label(l.status), count: l.n }))} totalLabel="With an LMIS status" empty="No LMIS statuses yet" />
      )}
      <Link to="/staff/processing" className="sa-foot">Open the LMIS board <Icon n="arrowRight" size="sm" /></Link>
    </section>
  );
}
