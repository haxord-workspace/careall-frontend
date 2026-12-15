import { Fragment, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, Donut, Empty, Kpi, Loading, PageHead, SearchBox, useEnter, useQ, Paged, ShowMore, DateInput } from '../../components/ui';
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
              <div className="tw fit">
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
      <div className="tw fit">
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
                  <div className="tw fit"><table><tbody>{list(b.assets.ledgers)}<tr className="tot"><td>Total assets</td><td className="r">{amt(b.assets.total)}</td></tr></tbody></table></div>
                </Card>
                <Card title="Liabilities and equity" actions={<b>{money(b.totalLiabilitiesAndEquity)}</b>} flat>
                  <div className="tw fit">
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
                    <div className="tw fit">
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
  const q = useQ<{ candidate: { id: string; refNo: string; fullName: string; client: string | null }; summary: Record<string, string>; lines: Array<{ entryId: string; entryNo: string; date: string; typeName: string; narration: string; ledgerCode: string; ledger: string; debit: string; credit: string; originalCurrency: string | null; originalAmount: string | null }> }>(['candidate-account', id], `/accounting/candidate-wise/${id}`);
  const nav = useNavigate();
  return (
    <Loading q={q}>
      {() => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <PageHead
            title={q.data!.candidate.fullName}
            sub={[q.data!.candidate.refNo, q.data!.candidate.client, 'Candidate account'].filter(Boolean).join(' · ')}
            crumb={<a onClick={onBack} style={{ cursor: 'pointer' }}>Candidate-wise</a>}
          >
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
                  <div className="tw fit">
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
                      <CartesianGrid vertical={false} stroke="#EEF1F9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="billed" name="Billed" fill="#4338CA" radius={[6, 6, 2, 2]} />
                      <Bar dataKey="received" name="Received" fill="#059669" radius={[6, 6, 2, 2]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
            <Card flat>
              <Paged items={q.data!} size={25}>
                {(rows) => (
                  <div className="tw fit">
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

// ---------- VAT, receivables ageing and sales ----------

const monthName = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

type VatRow = { month: string; taxable: string; output: string; input: string; net: string };
type VatDoc = { kind: string; invoiceId: string; no: string; date: string; party: string; rate: string; taxable: string; vat: string; total: string };

/** Output VAT on invoices (less credit notes) against input VAT, month by month. */
export function VatReport() {
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(today());
  const q = useQ<{ months: VatRow[]; totals: Omit<VatRow, 'month'>; documents: VatDoc[] }>(['vat', from, to], '/accounting/vat', { from, to });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="VAT" sub="Output VAT on invoices issued, less credit notes, against input VAT booked to the Input VAT Receivable ledgers.">
        <ExportButtons path="/accounting/vat" name={`vat-${from}-${to}`} query={{ from, to }} />
      </PageHead>
      <div className="toolbar" data-a><DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} /></div>
      <Loading q={q}>
        {() => {
          const t = q.data!.totals;
          const net = Number(t.net);
          return (
            <>
              <div className="kpis">
                <Kpi icon="chart" tone="p" value={money(t.taxable)} label="Taxable sales" />
                <Kpi icon="upload" tone="r" value={money(t.output)} label="Output VAT" />
                <Kpi icon="download" tone="g" value={money(t.input)} label="Input VAT" />
                <Kpi icon="money" tone={net >= 0 ? 'o' : 'g'} value={money(Math.abs(net))} label={net >= 0 ? 'VAT payable' : 'VAT refundable'} />
              </div>
              <Card title="By month" flat>
                {q.data!.months.length === 0 ? (
                  <Empty icon="chart" title="No VAT in this period" />
                ) : (
                  <div className="tw fit">
                    <table>
                      <thead><tr><th>Month</th><th className="r">Taxable</th><th className="r">Output VAT</th><th className="r">Input VAT</th><th className="r">Net</th></tr></thead>
                      <tbody>
                        {q.data!.months.map((m) => (
                          <tr key={m.month}><td>{monthName(m.month)}</td><td className="r">{amt(m.taxable)}</td><td className="r">{amt(m.output)}</td><td className="r">{amt(m.input)}</td><td className="r"><b>{amt(m.net)}</b></td></tr>
                        ))}
                        <tr className="tot"><td>Total</td><td className="r">{amt(t.taxable)}</td><td className="r">{amt(t.output)}</td><td className="r">{amt(t.input)}</td><td className="r">{amt(t.net)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
              {q.data!.documents.length > 0 && (
                <Card title="Invoices and credit notes with VAT" flat>
                  <Paged items={q.data!.documents} size={25}>
                    {(rows) => (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Document</th><th>Customer</th><th className="r">Rate</th><th className="r">Taxable</th><th className="r">VAT</th><th className="r">Total</th></tr></thead>
                          <tbody>
                            {rows.map((d) => (
                              <tr key={`${d.kind}-${d.no}`} className="cl" onClick={() => nav(`/staff/accounting/invoices/${d.invoiceId}`)}>
                                <td>{date(d.date)}</td><td><b>{d.no}</b> {d.kind === 'credit_note' && <span className="pill mu">Credit note</span>}</td><td>{d.party}</td><td className="r">{Number(d.rate)}%</td><td className="r">{amt(d.taxable)}</td><td className="r">{amt(d.vat)}</td><td className="r">{amt(d.total)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Paged>
                </Card>
              )}
            </>
          );
        }}
      </Loading>
    </div>
  );
}

type Buckets = { current: string; d30: string; d60: string; d90: string; over90: string; total: string };
const BUCKET_COLS: Array<[keyof Buckets, string]> = [['current', 'Not due'], ['d30', '1–30 days'], ['d60', '31–60 days'], ['d90', '61–90 days'], ['over90', 'Over 90 days']];

/** What clients owe, by how long it is overdue. */
export function Ageing() {
  const [asOf, setAsOf] = useState(today());
  const q = useQ<{ totals: Buckets; parties: Array<Buckets & { party: string; organisationId: string | null }>; invoices: Array<{ id: string; invoiceNo: string; issueDate: string; dueDate: string; party: string; total: string; balance: string; daysOverdue: number; bucket: keyof Buckets }> }>(['ageing', asOf], '/accounting/ageing', { asOf });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  const [show, setShow] = useState<'clients' | 'invoices'>('clients');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Receivables ageing" sub="Open invoice balances by days past the due date. Payments and credit notes after the date are not counted.">
        <ExportButtons path="/accounting/ageing" name={`receivables-ageing-${asOf}`} query={{ asOf }} />
      </PageHead>
      <div className="toolbar" data-a>
        <span className="mut">As of</span>
        <DateInput className="inp" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label="As of" />
        <button type="button" className={`chip${show === 'clients' ? ' on' : ''}`} onClick={() => setShow('clients')}>By client</button>
        <button type="button" className={`chip${show === 'invoices' ? ' on' : ''}`} onClick={() => setShow('invoices')}>By invoice</button>
      </div>
      <Loading q={q}>
        {() => {
          const t = q.data!.totals;
          return (
            <>
              <div className="kpis">
                <Kpi icon="money" tone="p" value={money(t.total)} label="Owed to us" />
                <Kpi icon="check" tone="g" value={money(t.current)} label="Not due yet" />
                <Kpi icon="clock" tone="o" value={money(Number(t.d30) + Number(t.d60))} label="1–60 days overdue" />
                <Kpi icon="x" tone="r" value={money(Number(t.d90) + Number(t.over90))} label="Over 60 days" />
              </div>
              <Card flat>
                {q.data!.invoices.length === 0 ? (
                  <Empty icon="check" title="Nothing owed on this date" />
                ) : show === 'clients' ? (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Client</th>{BUCKET_COLS.map(([, l]) => <th key={l} className="r">{l}</th>)}<th className="r">Total</th></tr></thead>
                      <tbody>
                        {q.data!.parties.map((p) => (
                          <tr key={p.organisationId ?? p.party} className={p.organisationId ? 'cl' : undefined} onClick={() => p.organisationId && nav(`/staff/clients/${p.organisationId}`)}>
                            <td><b>{p.party}</b></td>
                            {BUCKET_COLS.map(([k]) => <td key={k} className="r">{Number(p[k]) ? <span className={k === 'over90' || k === 'd90' ? 'pill bd' : undefined}>{amt(p[k])}</span> : '–'}</td>)}
                            <td className="r"><b>{amt(p.total)}</b></td>
                          </tr>
                        ))}
                        <tr className="tot"><td>Total</td>{BUCKET_COLS.map(([k]) => <td key={k} className="r">{amt(t[k])}</td>)}<td className="r">{amt(t.total)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Paged items={q.data!.invoices} size={25}>
                    {(rows) => (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Invoice</th><th>Client</th><th>Due</th><th className="r">Days overdue</th><th className="r">Total</th><th className="r">Balance</th></tr></thead>
                          <tbody>
                            {rows.map((r) => (
                              <tr key={r.id} className="cl" onClick={() => nav(`/staff/accounting/invoices/${r.id}`)}>
                                <td><b>{r.invoiceNo}</b></td><td>{r.party}</td><td>{date(r.dueDate)}</td>
                                <td className="r">{r.daysOverdue ? <span className={r.daysOverdue > 60 ? 'pill bd' : 'pill wa'}>{r.daysOverdue}</span> : 'Not due'}</td>
                                <td className="r">{amt(r.total)}</td><td className="r"><b>{amt(r.balance)}</b></td>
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
          );
        }}
      </Loading>
    </div>
  );
}

/** Sales before VAT, less credit notes: by month, client and service. */
export function SalesReport() {
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(today());
  const q = useQ<{
    totals: { invoices: number; net: string; vat: string; credits: string; gross: string };
    months: Array<{ month: string; invoices: number; net: string; vat: string; credits: string }>;
    clients: Array<{ party: string; organisationId: string | null; invoices: number; net: string; received: string; balance: string }>;
    services: Array<{ description: string; ledger: string | null; lines: number; quantity: string | null; net: string }>;
  }>(['sales', from, to], '/accounting/sales', { from, to });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Sales" sub="Invoiced sales before VAT, less credit notes.">
        <ExportButtons path="/accounting/sales" name={`sales-${from}-${to}`} query={{ from, to }} />
      </PageHead>
      <div className="toolbar" data-a><DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} /></div>
      <Loading q={q}>
        {() => {
          const d = q.data!;
          return (
            <>
              <div className="kpis">
                <Kpi icon="chart" tone="p" value={money(d.totals.net)} label="Net sales" />
                <Kpi icon="doc" tone="b" value={d.totals.invoices} label="Invoices" />
                <Kpi icon="money" tone="o" value={money(d.totals.vat)} label="VAT charged" />
                <Kpi icon="x" tone="r" value={money(d.totals.credits)} label="Credit notes" />
              </div>
              <Card title="By month">
                {d.months.length === 0 ? (
                  <Empty icon="chart" title="No sales in this period" />
                ) : (
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer>
                      <BarChart data={d.months.map((m) => ({ name: monthName(m.month), net: Number(m.net) }))} margin={{ left: -10 }}>
                        <CartesianGrid vertical={false} stroke="#EEF1F9" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="net" name="Net sales" fill="#4338CA" radius={[6, 6, 2, 2]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
              <div className="g2">
                <Card title="By client" flat>
                  <div className="tw fit">
                    <table>
                      <thead><tr><th>Client</th><th className="r">Invoices</th><th className="r">Net sales</th><th className="r">Balance</th></tr></thead>
                      <tbody>
                        {d.clients.map((c) => (
                          <tr key={c.organisationId ?? c.party} className={c.organisationId ? 'cl' : undefined} onClick={() => c.organisationId && nav(`/staff/clients/${c.organisationId}`)}>
                            <td><b>{c.party}</b></td><td className="r">{c.invoices}</td><td className="r">{amt(c.net)}</td><td className="r">{Number(c.balance) ? amt(c.balance) : '–'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
                <Card title="By service" flat>
                  <div className="tw fit">
                    <table>
                      <thead><tr><th>Service</th><th className="r">Qty</th><th className="r">Net sales</th></tr></thead>
                      <tbody>
                        {d.services.map((x) => (
                          <tr key={`${x.description}|${x.ledger}`}>
                            <td><b>{x.description}</b> {x.ledger && x.ledger !== x.description && <span className="mut">{x.ledger}</span>}</td><td className="r">{x.quantity ? Number(x.quantity) : x.lines}</td><td className="r">{amt(x.net)}</td>
                          </tr>
                        ))}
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
