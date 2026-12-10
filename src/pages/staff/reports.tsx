import { Fragment, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, Donut, Empty, Kpi, Loading, PageHead, SearchBox, useEnter, useQ, Paged, ShowMore, DateInput } from '../../components/ui';
import { useChartColors } from '../../lib/chartColors';
import { amt, date, money, today, yearStart } from '../../lib/format';
import { DateRange, ExportButtons } from './accounting';

export function TrialBalance() {
  const [asOf, setAsOf] = useState(today());
  const q = useQ<{ rows: Array<{ id: string; code: string; name: string; group: string; debit: string; credit: string }>; totalDebit: string; totalCredit: string; difference: string }>(['tb'], '/accounting/trial-balance', { asOf });
  const nav = useNavigate();
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Trial balance" sub="Closing balance of every ledger, opening balances included.">
        <DateInput className="inp" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label="As of" />
        <ExportButtons path="/accounting/trial-balance" name={`trial-balance-${asOf}`} query={{ asOf }} />
      </PageHead>
      <Loading q={q}>
        {() => (
          <>
            {Number(q.data!.difference) !== 0 && <div className="card pill bd" style={{ borderRadius: 16 }}>Opening balances differ by {amt(q.data!.difference)}. Fix the opening balances in Ledgers.</div>}
            <Card flat>
              <div className="tw">
                <table>
                  <thead><tr><th>Code</th><th>Ledger</th><th>Group</th><th className="r">Debit</th><th className="r">Credit</th></tr></thead>
                  <tbody>
                    {q.data!.rows.map((r) => (
                      <tr key={r.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${r.id}`)}>
                        <td>{r.code}</td><td>{r.name}</td><td className="mut">{r.group}</td><td className="r">{Number(r.debit) ? amt(r.debit) : ''}</td><td className="r">{Number(r.credit) ? amt(r.credit) : ''}</td>
                      </tr>
                    ))}
                    <tr className="tot"><td colSpan={3}>Total</td><td className="r">{amt(q.data!.totalDebit)}</td><td className="r">{amt(q.data!.totalCredit)}</td></tr>
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}

type Group = { group: string; total: string; ledgers: Array<{ id: string; code: string; name: string; amount: string }> };

function Section({ title, total, groups }: { title: string; total: string; groups: Group[] }) {
  const nav = useNavigate();
  return (
    <Card title={title} actions={<b>{money(total)}</b>} flat>
      <div className="tw">
        <table>
          <tbody>
            {groups.length === 0 && <tr><td className="mut">Nothing in this period</td></tr>}
            {groups.map((g) => (
              <Fragment key={g.group}>
                <tr className="grp"><td>{g.group}</td><td className="r">{amt(g.total)}</td></tr>
                {g.ledgers.map((l) => (
                  <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)}>
                    <td style={{ paddingLeft: 28 }}>{l.code} · {l.name}</td><td className="r">{amt(l.amount)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function ProfitLoss() {
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(today());
  const q = useQ<{ income: { total: string; groups: Group[] }; expenses: { total: string; groups: Group[] }; netProfit: string }>(['pl'], '/accounting/profit-loss', { from, to });
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Profit and loss">
        <ExportButtons path="/accounting/profit-loss" name={`profit-loss-${from}-${to}`} query={{ from, to }} />
      </PageHead>
      <div className="toolbar" data-a><DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} /></div>
      <Loading q={q}>
        {() => (
          <>
            <div className="kpis">
              <Kpi icon="chart" tone="g" value={money(q.data!.income.total)} label="Income" />
              <Kpi icon="money" tone="r" value={money(q.data!.expenses.total)} label="Expenses" />
              <Kpi icon="star" tone={Number(q.data!.netProfit) >= 0 ? 'p' : 'r'} value={money(q.data!.netProfit)} label={Number(q.data!.netProfit) >= 0 ? 'Net profit' : 'Net loss'} />
            </div>
            <div className="g2">
              <Section title="Income" total={q.data!.income.total} groups={q.data!.income.groups} />
              <Section title="Expenses" total={q.data!.expenses.total} groups={q.data!.expenses.groups} />
            </div>
          </>
        )}
      </Loading>
    </div>
  );
}

export function BalanceSheet() {
  const [asOf, setAsOf] = useState(today());
  const q = useQ<any>(['bs'], '/accounting/balance-sheet', { asOf });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  const list = (ls: Array<{ id: string; code: string; name: string; amount: string }>) =>
    ls.map((l) => (
      <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)}>
        <td>{l.code} · {l.name}</td><td className="r">{amt(l.amount)}</td>
      </tr>
    ));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Balance sheet">
        <DateInput className="inp" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label="As of" />
        <ExportButtons path="/accounting/balance-sheet" name={`balance-sheet-${asOf}`} query={{ asOf }} />
      </PageHead>
      <Loading q={q}>
        {() => {
          const b = q.data;
          return (
            <>
              {Number(b.difference) !== 0 && <div className="card pill bd" style={{ borderRadius: 16 }}>Out of balance by {amt(b.difference)} (opening balances). Correct them in Ledgers.</div>}
              <div className="g2">
                <Card title="Assets" actions={<b>{money(b.assets.total)}</b>} flat>
                  <div className="tw"><table><tbody>{list(b.assets.ledgers)}<tr className="tot"><td>Total assets</td><td className="r">{amt(b.assets.total)}</td></tr></tbody></table></div>
                </Card>
                <Card title="Liabilities and equity" actions={<b>{money(b.totalLiabilitiesAndEquity)}</b>} flat>
                  <div className="tw">
                    <table>
                      <tbody>
                        <tr className="grp"><td>Liabilities</td><td className="r">{amt(b.liabilities.total)}</td></tr>
                        {list(b.liabilities.ledgers)}
                        <tr className="grp"><td>Equity</td><td className="r">{amt(b.equity.total)}</td></tr>
                        {list(b.equity.ledgers)}
                        <tr><td>Profit to date</td><td className="r">{amt(b.equity.profitToDate)}</td></tr>
                        <tr className="tot"><td>Total</td><td className="r">{amt(b.totalLiabilitiesAndEquity)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </Card>
              </div>
            </>
          );
        }}
      </Loading>
    </div>
  );
}

export function CandidateWise() {
  const [sp, setSp] = useSearchParams();
  const one = sp.get('candidate');
  const [q, setQ] = useState('');
  const list = useQ<{ items: Array<{ candidateId: string; refNo: string; fullName: string; client: string | null; billed: string; tax: string; costs: string; received: string; outstanding: string; profit: string }>; totals: Record<string, string> }>(['candidate-wise'], '/accounting/candidate-wise');
  const ref = useEnter(one);
  if (one) return <CandidateAccount id={one} onBack={() => setSp({})} />;
  const rows = (list.data?.items ?? []).filter((r) => !q || r.fullName.toLowerCase().includes(q.toLowerCase()) || r.refNo.toLowerCase().includes(q.toLowerCase()));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Candidate-wise accounts" sub="What each candidate was billed, what Careall spent, what was received and the profit.">
        <ExportButtons path="/accounting/candidate-wise" name={`candidate-wise-${today()}`} />
      </PageHead>
      <Loading q={list}>
        {() => (
          <>
            <div className="kpis">
              <Kpi plain icon="doc" tone="p" value={money(list.data!.totals.billed)} label="Billed" />
              <Kpi plain icon="money" tone="r" value={money(list.data!.totals.costs)} label="Costs" />
              <Kpi plain icon="check" tone="g" value={money(list.data!.totals.received)} label="Received" />
              <Kpi plain icon="clock" tone="a" value={money(list.data!.totals.outstanding)} label="Outstanding" />
              <Kpi plain icon="star" tone="v" value={money(list.data!.totals.profit)} label="Profit" />
            </div>
            <div className="toolbar" data-a><SearchBox value={q} onChange={setQ} placeholder="Candidate" /></div>
            <Card flat>
              {rows.length === 0 ? <Empty icon="book" title="No candidate accounts yet" /> : (
                <Paged items={rows} size={25}>
                  {(rows) => (
                    <div className="tw">
                      <table>
                        <thead><tr><th>Candidate</th><th>Client</th><th className="r">Billed</th><th className="r">Tax</th><th className="r">Costs</th><th className="r">Received</th><th className="r">Outstanding</th><th className="r">Profit</th></tr></thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.candidateId} className="cl" onClick={() => setSp({ candidate: r.candidateId })}>
                              <td><b>{r.fullName}</b> <span className="mut">{r.refNo}</span></td><td>{r.client ?? '–'}</td>
                              <td className="r">{amt(r.billed)}</td><td className="r">{amt(r.tax)}</td><td className="r">{amt(r.costs)}</td><td className="r">{amt(r.received)}</td><td className="r">{amt(r.outstanding)}</td><td className="r"><b>{amt(r.profit)}</b></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Paged>
              )}
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}

function CandidateAccount({ id, onBack }: { id: string; onBack: () => void }) {
  const q = useQ<{ summary: Record<string, string>; lines: Array<{ entryId: string; entryNo: string; date: string; typeName: string; narration: string; ledgerCode: string; ledger: string; debit: string; credit: string; originalCurrency: string | null; originalAmount: string | null }> }>(['candidate-account', id], `/accounting/candidate-wise/${id}`);
  const nav = useNavigate();
  return (
    <Loading q={q}>
      {() => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <PageHead title="Candidate account" crumb={<a onClick={onBack} style={{ cursor: 'pointer' }}>Candidate-wise</a>}>
            <Link className="btn s" to={`/staff/candidates/${id}`}>Profile</Link>
          </PageHead>
          <div className="kpis">
            <Kpi plain icon="doc" tone="p" value={money(q.data!.summary.billed)} label="Billed" />
            <Kpi plain icon="money" tone="r" value={money(q.data!.summary.costs)} label="Costs" />
            <Kpi plain icon="check" tone="g" value={money(q.data!.summary.received)} label="Received" />
            <Kpi plain icon="star" tone="v" value={money(q.data!.summary.profit)} label="Profit" />
          </div>
          <Card flat>
            {q.data!.lines.length === 0 ? <Empty icon="book" title="No postings for this candidate" /> : (
              <ShowMore items={q.data!.lines} step={100}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Date</th><th>Voucher</th><th>Ledger</th><th>Narration</th><th className="r">Debit</th><th className="r">Credit</th></tr></thead>
                      <tbody>
                        {rows.map((l, i) => (
                          <tr key={i} className="cl" onClick={() => nav(`/staff/accounting/vouchers/${l.entryId}`)}>
                            <td>{date(l.date)}</td><td>{l.entryNo}<div className="mut" style={{ fontSize: 11 }}>{l.typeName}</div></td><td>{l.ledgerCode} · {l.ledger}</td>
                            <td>{l.narration}{l.originalCurrency ? <span className="mut"> ({money(l.originalAmount, l.originalCurrency)})</span> : null}</td>
                            <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td><td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ShowMore>
            )}
          </Card>
        </div>
      )}
    </Loading>
  );
}

export function ClientWise() {
  const q = useQ<Array<{ organisationId: string; shortName: string; name: string; billed: string; received: string; outstanding: string; overdue: string; invoices: number }>>(['client-wise'], '/accounting/client-wise');
  const ref = useEnter(q.data);
  const nav = useNavigate();
  const c = useChartColors();
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Client-wise" sub="Billing and collection by organisation." />
      <Loading q={q}>
        {() => (
          <>
            <div className="g2">
              <Card title="Outstanding by client">
                <Donut data={q.data!.map((c) => ({ name: c.shortName, value: Math.round(Number(c.outstanding)) }))} empty="Nothing outstanding" />
              </Card>
              <Card title="Billed and received">
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <BarChart data={q.data!.map((c) => ({ name: c.shortName, billed: Number(c.billed), received: Number(c.received) }))} margin={{ left: -10 }}>
                      <CartesianGrid vertical={false} stroke={c.border} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: c.muted }} axisLine={{ stroke: c.border }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: c.muted }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: c.card, borderColor: c.border, color: c.text, borderRadius: 12 }} itemStyle={{ color: c.text }} />
                      <Bar dataKey="billed" name="Billed" fill={c.chart[0]} radius={[6, 6, 2, 2]} isAnimationActive={false} />
                      <Bar dataKey="received" name="Received" fill={c.chart[2]} radius={[6, 6, 2, 2]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
            <Card flat>
              <Paged items={q.data!} size={25}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Client</th><th className="r">Invoices</th><th className="r">Billed</th><th className="r">Received</th><th className="r">Outstanding</th><th className="r">Overdue</th></tr></thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.organisationId} className="cl" onClick={() => nav(`/staff/clients/${c.organisationId}`)}>
                            <td><b>{c.shortName}</b> <span className="mut">{c.name}</span></td><td className="r">{c.invoices}</td><td className="r">{amt(c.billed)}</td><td className="r">{amt(c.received)}</td><td className="r">{amt(c.outstanding)}</td><td className="r">{Number(c.overdue) ? <span className="pill bd">{amt(c.overdue)}</span> : '–'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Paged>
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}
