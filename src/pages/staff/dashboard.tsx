import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Icon } from '../../components/icons';
import { Card, Donut, Empty, Kpi, Loading, Pill, useEnter, useQ } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useChartColors } from '../../lib/chartColors';
import { ago, date, label, money } from '../../lib/format';

interface Dash {
  candidates: { total: number; draft: number; published: number; rejected: number; private: number; addedThisMonth: number };
  placements: { selected: number; processing: number; departed: number; cancelled: number; departedThisMonth: number };
  pipeline: Array<{ code: string; name: string; n: number }>;
  lmis: Array<{ status: string; n: number }>;
  byClient: Array<{ org: string; n: number }>;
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
  const c = useChartColors();
  const [recentLimit, setRecentLimit] = useState(5);
  const hour = new Date().getHours();
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section className="hero" data-a>
        <h1>
          Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {user?.fullName.split(' ')[0]}
        </h1>
        <p>Here is what is happening across candidates, processing and accounts today.</p>
        <div className="acts" style={{ marginTop: 16 }}>
          {can('candidates', 'create') && (
            <button type="button" className="btn p" onClick={() => nav('/staff/candidates/new')}>
              <Icon n="plus" size="sm" /> Add candidate
            </button>
          )}
          {can('lmis') && (
            <button type="button" className="btn" onClick={() => nav('/staff/processing')}>
              <Icon n="plane" size="sm" /> LMIS board
            </button>
          )}
          {can('accounting') && (
            <button type="button" className="btn" onClick={() => nav('/staff/accounting/day-book')}>
              <Icon n="book" size="sm" /> Day book
            </button>
          )}
        </div>
      </section>
      <Loading q={q}>
        {() => {
          const d = q.data!;
          return (
            <>
              <div className="kpis">
                <Kpi icon="users" tone="p" value={d.candidates.total} label="Candidates" />
                <Kpi icon="globe" tone="c" value={d.candidates.published} label="Published now" />
                <Kpi icon="clip" tone="v" value={d.placements.selected + d.placements.processing} label="Selected and in process" />
                <Kpi icon="plane" tone="g" value={d.placements.departedThisMonth} label="Departed this month" />
                {d.money && <Kpi icon="money" tone="a" value={money(d.money.outstanding)} label="Outstanding invoices" />}
                {d.money && <Kpi icon="chart" tone="r" value={money(d.money.incomeThisMonth)} label="Income this month" />}
              </div>
              <div className="g21">
                <Card title="Processing pipeline" actions={<Link to="/staff/processing" className="btn sm s">Open board</Link>}>
                  <div className="h-64 w-full">
                    <ResponsiveContainer>
                      <BarChart data={d.pipeline.filter((p) => !['departed', 'arrived'].includes(p.code))} margin={{ left: -16, right: 8, bottom: 8 }}>
                        <CartesianGrid vertical={false} stroke={c.border} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: c.muted }} axisLine={{ stroke: c.border }} tickLine={false} interval={0} angle={-28} textAnchor="end" height={78} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.muted }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: c.card, borderColor: c.border, color: c.text, borderRadius: 12 }} itemStyle={{ color: c.text }} />
                        <Bar dataKey="n" name="Candidates" fill={c.chart[0]} radius={[6, 6, 2, 2]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card title="LMIS status">
                  <Donut data={d.lmis.map((l) => ({ name: label(l.status), value: l.n }))} empty="No LMIS statuses yet" />
                </Card>
              </div>
              <div className="g3">
                <Card title="Candidates by status">
                  <Donut
                    data={[
                      { name: 'Draft', value: d.candidates.draft },
                      { name: 'Published', value: d.candidates.published },
                      { name: 'Selected', value: d.placements.selected },
                      { name: 'In process', value: d.placements.processing },
                      { name: 'Departed', value: d.placements.departed },
                      { name: 'Rejected', value: d.candidates.rejected },
                    ]}
                  />
                </Card>
                <Card title="Selections and departures">
                  <div className="h-64 w-full">
                    <ResponsiveContainer>
                      <BarChart data={d.trend} margin={{ left: -20, right: 8 }}>
                        <CartesianGrid vertical={false} stroke={c.border} />
                        <XAxis dataKey="m" tick={{ fontSize: 11, fill: c.muted }} axisLine={{ stroke: c.border }} tickLine={false} tickFormatter={(m: string) => new Date(`${m}-01`).toLocaleString('en', { month: 'short' })} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: c.muted }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: c.card, borderColor: c.border, color: c.text, borderRadius: 12 }} itemStyle={{ color: c.text }} />
                        <Bar dataKey="selected" name="Selected" fill={c.chart[1]} radius={[6, 6, 2, 2]} isAnimationActive={false} />
                        <Bar dataKey="departed" name="Departed" fill={c.chart[2]} radius={[6, 6, 2, 2]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card title="Active by client">
                  <Donut data={d.byClient.map((c) => ({ name: c.org, value: c.n }))} empty="No active placements" />
                </Card>
              </div>
              <div className="g3">
                <Card title="Needs attention">
                  <div>
                    {[
                      { n: d.pending.privateRequests, t: 'Private requests to decide', to: '/staff/private-requests', show: can('candidates') },
                      { n: d.pending.awaitingVisa, t: 'Selections waiting for the visa', to: '/staff/processing', show: can('lmis') },
                      { n: d.pending.draftVouchers, t: 'Draft vouchers not posted', to: '/staff/accounting/vouchers?status=draft', show: can('accounting') },
                      { n: d.money?.overdueCount ?? 0, t: `Overdue invoices ${d.money ? `(${money(d.money.overdue)})` : ''}`, to: '/staff/accounting/invoices?status=overdue', show: Boolean(d.money) },
                    ]
                      .filter((x) => x.show)
                      .map((x) => (
                        <Link key={x.t} to={x.to} className="line-it" style={{ color: 'inherit', alignItems: 'center' }}>
                          <span className={`pill ${x.n ? 'wa' : 'ok'}`}>{x.n}</span>
                          <span style={{ flex: 1 }}>{x.t}</span>
                          <Icon n="right" size="sm" />
                        </Link>
                      ))}
                  </div>
                </Card>
                <Card title="Expiring documents">
                  {d.expiring.length === 0 ? (
                    <Empty icon="check" title="Nothing expiring soon" />
                  ) : (
                    d.expiring.slice(0, 7).map((x) => (
                      <Link key={`${x.candidateId}${x.document}`} to={`/staff/candidates/${x.candidateId}`} className="line-it" style={{ color: 'inherit' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <b>{x.fullName}</b>
                          <div className="mut" style={{ fontSize: 12 }}>
                            {x.refNo} · {x.document}
                          </div>
                        </div>
                        <Pill s={x.expired ? 'expired' : 'pending'}>{date(x.expiresOn)}</Pill>
                      </Link>
                    ))
                  )}
                </Card>
                {d.money ? (
                  <Card title="Cash and bank" actions={<Link to="/staff/accounting/cash-bank" className="btn sm s">Books</Link>}>
                    {d.money.cashBank.map((cb) => {
                      const neg = Number(cb.balance) < 0 || String(cb.balance).trim().startsWith('-');
                      return (
                        <div key={cb.name} className="line-it" style={{ alignItems: 'center' }}>
                          <span className="av sm">
                            <Icon n={cb.kind === 'cash' ? 'money' : 'bank'} size="sm" />
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }}>{cb.name}</span>
                          <b style={{ fontVariantNumeric: 'tabular-nums', color: neg ? 'var(--danger)' : undefined }}>
                            {money(cb.balance, cb.currency)}
                          </b>
                        </div>
                      );
                    })}
                  </Card>
                ) : (
                  <Card title="This month">
                    <div className="kv">
                      <span>Candidates added</span>
                      <b>{d.candidates.addedThisMonth}</b>
                      <span>Departed</span>
                      <b>{d.placements.departedThisMonth}</b>
                      <span>Private candidates</span>
                      <b>{d.candidates.private}</b>
                    </div>
                  </Card>
                )}
              </div>
              <Card title="Recent activity">
                {d.recent.length === 0 ? (
                  <Empty title="No activity yet" />
                ) : (
                  <>
                    {d.recent.slice(0, recentLimit).map((r) => (
                      <Link key={r.id} to={`/staff/candidates/${r.candidateId}`} className="line-it" style={{ color: 'inherit' }}>
                        <span className="av sm">
                          <Icon n="clock" size="sm" />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <b>{r.fullName}</b> <span className="mut">· {r.refNo}</span>
                          <div className="mut" style={{ fontSize: 12.5 }}>{r.message}</div>
                        </div>
                        <span className="mut" style={{ fontSize: 12, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{ago(r.at)}</span>
                      </Link>
                    ))}
                    {d.recent.length > 5 && (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, paddingTop: 12 }}>
                        {recentLimit < d.recent.length && (
                          <button
                            type="button"
                            className="btn sm s"
                            onClick={() => setRecentLimit((n) => Math.min(d.recent.length, n + 5))}
                          >
                            {recentLimit === 5 ? 'View all activity' : 'Show more'}
                          </button>
                        )}
                        {recentLimit > 5 && (
                          <button
                            type="button"
                            className="btn sm ghost"
                            onClick={() => setRecentLimit(5)}
                          >
                            Show less
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </Card>
            </>
          );
        }}
      </Loading>
    </div>
  );
}
