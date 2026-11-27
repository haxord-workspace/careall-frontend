import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { FileDrop } from '../../components/files';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Kpi, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, useToast } from '../../components/ui';
import { del, download, get, patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt, date, label, money, monthStart, today, yearStart } from '../../lib/format';

export interface Ledger {
  id: string;
  code: string;
  name: string;
  type: string;
  groupName: string;
  openingBalance: string;
  isControl: boolean;
  isActive: boolean;
  currency: string;
  cashBank: null | { kind: 'cash' | 'bank'; bankName: string | null; last4: string | null };
  totalDebit: string;
  totalCredit: string;
  balance: string;
  nature: 'Dr' | 'Cr';
  inUse: boolean;
}

export const VTYPES: Record<string, { name: string; tone: string; icon: string }> = {
  cash_receipt: { name: 'Cash receipt', tone: 'g', icon: 'money' },
  bank_receipt: { name: 'Bank receipt', tone: 'c', icon: 'bank' },
  cash_payment: { name: 'Cash payment', tone: 'r', icon: 'money' },
  bank_payment: { name: 'Bank payment', tone: 'v', icon: 'bank' },
  contra: { name: 'Contra', tone: 'a', icon: 'swap' },
  journal: { name: 'Journal', tone: 'p', icon: 'book' },
  opening: { name: 'Opening', tone: 'p', icon: 'book' },
  sales: { name: 'Sales', tone: 'g', icon: 'doc' },
  purchase: { name: 'Purchase', tone: 'r', icon: 'doc' },
  reversal: { name: 'Reversal', tone: 'r', icon: 'refresh' },
};
const GROUPS: Record<string, string[]> = { receipt: ['cash_receipt', 'bank_receipt'], payment: ['cash_payment', 'bank_payment'], contra: ['contra'], journal: ['journal', 'opening'] };

export function ExportButtons({ path, name, query }: { path: string; name: string; query?: Record<string, string | undefined> }) {
  const toast = useToast();
  const go = (format: 'csv' | 'xlsx') => download(path, `${name}.${format}`, { ...query, format }).catch((e) => toast((e as Error).message, 'err'));
  return (
    <>
      <Btn small icon="download" onClick={() => go('csv')}>
        CSV
      </Btn>
      <Btn small kind="g" icon="download" onClick={() => go('xlsx')}>
        Excel
      </Btn>
    </>
  );
}

export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (f: string, t: string) => void }) {
  return (
    <div className="toolbar">
      <input className="inp" type="date" value={from} onChange={(e) => onChange(e.target.value, to)} aria-label="From" />
      <span className="mut">to</span>
      <input className="inp" type="date" value={to} onChange={(e) => onChange(from, e.target.value)} aria-label="To" />
      <button className="chip" onClick={() => onChange(today(), today())}>Today</button>
      <button className="chip" onClick={() => onChange(monthStart(), today())}>This month</button>
      <button className="chip" onClick={() => onChange(yearStart(), today())}>This year</button>
    </div>
  );
}

// ---------- day book ----------

export function DayBook() {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [type, setType] = useState('');
  const q = useQ<{ entries: Array<{ id: string; entryNo: string; date: string; type: string; typeName: string; narration: string; party: string | null; total: string; lines: Array<{ code: string; ledger: string; debit: string; credit: string; memo: string | null; candidate: string | null }> }>; totals: { debit: string; credit: string; vouchers: number }; byType: Array<{ type: string; typeName: string; count: number }> }>(['day-book'], '/accounting/day-book', { from, to, type });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Day book" sub="Every posted voucher for the period, line by line.">
        <ExportButtons path="/accounting/day-book" name={`day-book-${from}-${to}`} query={{ from, to, type: type || undefined }} />
      </PageHead>
      <div className="toolbar" data-a>
        <DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} />
        <select className="inp" value={type} onChange={(e) => setType(e.target.value)} aria-label="Voucher type">
          <option value="">All voucher types</option>
          {Object.entries(VTYPES).map(([k, v]) => (
            <option key={k} value={k}>{v.name}</option>
          ))}
        </select>
      </div>
      <Loading q={q}>
        {() => (
          <>
            <div className="kpis">
              <Kpi icon="doc" tone="p" value={q.data!.totals.vouchers} label="Vouchers" />
              <Kpi icon="right" tone="g" value={money(q.data!.totals.debit)} label="Total debit" />
              <Kpi icon="left" tone="c" value={money(q.data!.totals.credit)} label="Total credit" />
            </div>
            <Card flat>
              {q.data!.entries.length === 0 ? (
                <Empty icon="book" title="No vouchers in this period" />
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr><th>Date</th><th>Voucher</th><th>Particulars</th><th className="r">Debit</th><th className="r">Credit</th></tr>
                    </thead>
                    <tbody>
                      {q.data!.entries.map((e) => (
                        <Fragment key={e.id}>
                          <tr className="grp cl" onClick={() => nav(`/staff/accounting/vouchers/${e.id}`)}>
                            <td>{date(e.date)}</td>
                            <td>{e.entryNo} · {e.typeName}</td>
                            <td colSpan={3} style={{ textTransform: 'none', letterSpacing: 0 }}>{e.narration}{e.party ? ` · ${e.party}` : ''}</td>
                          </tr>
                          {e.lines.map((l, i) => (
                            <tr key={`${e.id}${i}`}>
                              <td />
                              <td className="mut">{l.code}</td>
                              <td style={{ paddingLeft: Number(l.credit) > 0 ? 34 : 14 }}>{Number(l.credit) > 0 ? 'To ' : ''}{l.ledger}{l.candidate ? <span className="mut"> · {l.candidate}</span> : null}</td>
                              <td className="r">{Number(l.debit) > 0 ? amt(l.debit) : ''}</td>
                              <td className="r">{Number(l.credit) > 0 ? amt(l.credit) : ''}</td>
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                      <tr className="tot"><td colSpan={3}>Total</td><td className="r">{amt(q.data!.totals.debit)}</td><td className="r">{amt(q.data!.totals.credit)}</td></tr>
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}

// ---------- vouchers ----------

export function Vouchers() {
  const [sp, setSp] = useSearchParams();
  const group = sp.get('group') ?? '';
  const status = sp.get('status') ?? '';
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const list = useQ<Array<{ id: string; entryNo: string; date: string; type: string; typeName: string; narration: string; party: string | null; status: string; amount: string; reversed: boolean; sourceType: string | null }>>(['vouchers'], '/accounting/vouchers', { status, q: dq });
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(group);
  const rows = (list.data ?? []).filter((v) => !group || GROUPS[group]?.includes(v.type));
  const types = group ? GROUPS[group] : ['cash_receipt', 'bank_receipt', 'cash_payment', 'bank_payment', 'contra', 'journal'];
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title={group ? `${label(group)} vouchers` : 'Vouchers'} sub="Cash and bank are separate vouchers. Journals never touch cash or bank; contra moves money between cash and bank only.">
        {can('accounting', 'create') &&
          types.filter((t) => t !== 'opening').map((t) => (
            <Btn key={t} kind={({ r: 'd', a: 'w' } as Record<string, string>)[VTYPES[t].tone] ?? VTYPES[t].tone} icon="plus" onClick={() => nav(`/staff/accounting/vouchers/new?type=${t}`)}>
              {VTYPES[t].name}
            </Btn>
          ))}
      </PageHead>
      <div className="toolbar" data-a>
        <Tabs value={group} onChange={(v) => setSp(v ? { group: v } : {})} items={[['', 'All'], ['receipt', 'Receipts'], ['payment', 'Payments'], ['contra', 'Contra'], ['journal', 'Journal']]} />
        <select className="inp" value={status} onChange={(e) => setSp({ ...(group ? { group } : {}), ...(e.target.value ? { status: e.target.value } : {}) })} aria-label="Status">
          <option value="">Posted and draft</option>
          <option value="posted">Posted</option>
          <option value="draft">Draft</option>
        </select>
        <SearchBox value={q} onChange={setQ} placeholder="Number, narration, party" />
      </div>
      <Card flat>
        <Loading q={list}>
          {() =>
            rows.length === 0 ? (
              <Empty icon="book" title="No vouchers" />
            ) : (
              <div className="tw">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Number</th><th>Type</th><th>Narration</th><th>Status</th><th className="r">Amount</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((v) => (
                      <tr key={v.id} className="cl" onClick={() => nav(`/staff/accounting/vouchers/${v.id}`)}>
                        <td>{date(v.date)}</td>
                        <td><b>{v.entryNo}</b></td>
                        <td>{v.typeName}</td>
                        <td>{v.narration}{v.party ? <span className="mut"> · {v.party}</span> : null}</td>
                        <td><Pill s={v.status} /> {v.reversed && <span className="pill bd">Reversed</span>} {v.sourceType && !['voucher', 'opening'].includes(v.sourceType) && <span className="pill mu">Auto</span>}</td>
                        <td className="r">{amt(v.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
    </div>
  );
}

type Line = { accountId: string; debit: string; credit: string; memo: string };
type Against = { accountId: string; amount: string; memo: string };

export function VoucherNew() {
  const [sp] = useSearchParams();
  const alterId = sp.get('alter');
  const [type, setType] = useState(sp.get('type') ?? 'journal');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const [d, setD] = useState({ date: today(), narration: '', reference: '', party: '' });
  const [cbId, setCbId] = useState('');
  const [rows, setRows] = useState<Against[]>([{ accountId: '', amount: '', memo: '' }]);
  const [contra, setContra] = useState({ from: '', to: '', amount: '' });
  const [lines, setLines] = useState<Line[]>([{ accountId: '', debit: '', credit: '', memo: '' }, { accountId: '', debit: '', credit: '', memo: '' }]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  const simple = ['cash_receipt', 'bank_receipt', 'cash_payment', 'bank_payment'].includes(type) && !alterId;
  const kind = type.startsWith('cash') ? 'cash' : 'bank';
  const all = (ledgers.data ?? []).filter((l) => l.isActive);
  const cb = all.filter((l) => l.cashBank?.kind === kind);
  const other = all.filter((l) => !l.cashBank && !(type === 'journal' && l.isControl));
  const cashBankAll = all.filter((l) => l.cashBank);

  useEffect(() => {
    if (!alterId) return;
    get(`/accounting/vouchers/${alterId}`).then((v) => {
      setType(v.entryType);
      setD({ date: today(), narration: v.narration, reference: v.reference ?? '', party: v.party ?? '' });
      setLines(v.lines.map((l: any) => ({ accountId: l.accountId, debit: Number(l.debit) ? l.debit : '', credit: Number(l.credit) ? l.credit : '', memo: l.memo ?? '' })));
    });
  }, [alterId]);

  const built = useMemo(() => {
    if (simple) {
      const recv = type.endsWith('receipt');
      const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
      return [
        ...(recv ? [{ accountId: cbId, debit: total.toFixed(2), credit: '0', memo: null }] : []),
        ...rows.filter((r) => r.accountId && Number(r.amount) > 0).map((r) => (recv ? { accountId: r.accountId, debit: '0', credit: r.amount, memo: r.memo || null } : { accountId: r.accountId, debit: r.amount, credit: '0', memo: r.memo || null })),
        ...(!recv ? [{ accountId: cbId, debit: '0', credit: total.toFixed(2), memo: null }] : []),
      ];
    }
    if (type === 'contra' && !alterId) return [{ accountId: contra.to, debit: contra.amount, credit: '0', memo: null }, { accountId: contra.from, debit: '0', credit: contra.amount, memo: null }];
    return lines.filter((l) => l.accountId).map((l) => ({ accountId: l.accountId, debit: l.debit || '0', credit: l.credit || '0', memo: l.memo || null }));
  }, [simple, type, rows, cbId, contra, lines, alterId]);
  const dr = built.reduce((a, l) => a + Number(l.debit || 0), 0);
  const cr = built.reduce((a, l) => a + Number(l.credit || 0), 0);

  async function save(postIt: boolean) {
    setBusy(true);
    try {
      const body = { type, ...d, reference: d.reference || null, party: d.party || null, lines: built, post: postIt };
      const r = alterId ? await post<{ replacement: { id: string; entryNo: string }; reversal: string }>(`/accounting/vouchers/${alterId}/alter`, body) : await post<{ id: string; entryNo: string }>('/accounting/vouchers', body);
      const created = 'replacement' in r ? r.replacement : r;
      toast(alterId ? `Altered: ${(r as { reversal: string }).reversal} reversed the original, ${created.entryNo} posted` : `${created.entryNo} ${postIt ? 'posted' : 'saved as draft'}`);
      nav(`/staff/accounting/vouchers/${created.id}`);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  }

  const opts = (xs: Ledger[]) => xs.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title={alterId ? 'Alter voucher' : `New ${VTYPES[type]?.name ?? 'voucher'}`} sub={alterId ? 'The original is reversed and this corrected voucher is posted in its place.' : type === 'journal' ? 'Adjustments between non-cash ledgers. Cash and bank are not allowed here.' : type === 'contra' ? 'Move money between cash and bank, or between two banks.' : `Money ${type.endsWith('receipt') ? 'received into' : 'paid from'} a ${kind} account.`} />
      {!alterId && (
        <Tabs value={type} onChange={setType} items={(['cash_receipt', 'bank_receipt', 'cash_payment', 'bank_payment', 'contra', 'journal'] as const).map((t) => [t, VTYPES[t].name] as [string, string])} />
      )}
      <Card>
        <div className="fg">
          <Field label="Date"><input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></Field>
          <Field label="Narration"><input value={d.narration} onChange={(e) => setD({ ...d, narration: e.target.value })} /></Field>
          <Field label="Party"><input value={d.party} onChange={(e) => setD({ ...d, party: e.target.value })} /></Field>
          <Field label="Reference"><input value={d.reference} onChange={(e) => setD({ ...d, reference: e.target.value })} /></Field>
        </div>
      </Card>
      {simple && (
        <Card title={type.endsWith('receipt') ? 'Received' : 'Paid'}>
          <div className="fg">
            <Field label={type.endsWith('receipt') ? `Into (${kind})` : `From (${kind})`}>
              <Select value={cbId} onChange={setCbId} options={opts(cb)} placeholder={`Choose ${kind} account`} />
            </Field>
          </div>
          <h4 style={{ margin: '16px 0 8px' }}>{type.endsWith('receipt') ? 'Received from (credit)' : 'Paid for (debit)'}</h4>
          {rows.map((r, i) => (
            <div key={i} className="toolbar" style={{ marginBottom: 8 }}>
              <select className="inp" style={{ flex: 2 }} value={r.accountId} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, accountId: e.target.value } : x)))}>
                <option value="">Ledger</option>
                {opts(other).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <input className="inp" inputMode="decimal" placeholder="Amount" value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              <input className="inp" placeholder="Memo" value={r.memo} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, memo: e.target.value } : x)))} />
              {rows.length > 1 && <Btn small kind="ghost" icon="trash" aria-label="Remove line" onClick={() => setRows(rows.filter((_, j) => j !== i))} />}
            </div>
          ))}
          <Btn small kind="s" icon="plus" onClick={() => setRows([...rows, { accountId: '', amount: '', memo: '' }])}>Line</Btn>
        </Card>
      )}
      {type === 'contra' && !alterId && (
        <Card title="Transfer">
          <div className="fg">
            <Field label="From"><Select value={contra.from} onChange={(x) => setContra({ ...contra, from: x })} options={opts(cashBankAll)} placeholder="Cash or bank" /></Field>
            <Field label="To"><Select value={contra.to} onChange={(x) => setContra({ ...contra, to: x })} options={opts(cashBankAll.filter((l) => l.id !== contra.from))} placeholder="Cash or bank" /></Field>
            <Field label="Amount"><input inputMode="decimal" value={contra.amount} onChange={(e) => setContra({ ...contra, amount: e.target.value })} /></Field>
          </div>
        </Card>
      )}
      {(!simple && !(type === 'contra' && !alterId)) && (
        <Card title="Lines">
          <div className="tw">
            <table>
              <thead><tr><th>Ledger</th><th className="r">Debit</th><th className="r">Credit</th><th>Memo</th><th /></tr></thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td style={{ minWidth: 220 }}>
                      <select className="inp" style={{ width: '100%' }} value={l.accountId} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, accountId: e.target.value } : x)))}>
                        <option value="">Ledger</option>
                        {opts(type === 'journal' ? other : all).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    <td><input className="inp" style={{ width: 120, textAlign: 'right' }} inputMode="decimal" value={l.debit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, debit: e.target.value, credit: e.target.value ? '' : x.credit } : x)))} /></td>
                    <td><input className="inp" style={{ width: 120, textAlign: 'right' }} inputMode="decimal" value={l.credit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, credit: e.target.value, debit: e.target.value ? '' : x.debit } : x)))} /></td>
                    <td><input className="inp" value={l.memo} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, memo: e.target.value } : x)))} /></td>
                    <td>{lines.length > 2 && <Btn small kind="ghost" icon="trash" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Btn small kind="s" icon="plus" onClick={() => setLines([...lines, { accountId: '', debit: '', credit: '', memo: '' }])}>Line</Btn>
        </Card>
      )}
      <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>Debit <b>{amt(dr)}</b></span>
        <span>Credit <b>{amt(cr)}</b></span>
        {Math.abs(dr - cr) > 0.001 ? <span className="pill bd">Difference {amt(dr - cr)}</span> : dr > 0 ? <span className="pill ok">Balanced</span> : null}
        <div style={{ flex: 1 }} />
        {!alterId && <Btn busy={busy} onClick={() => save(false)}>Save draft</Btn>}
        <Btn kind="p" icon="check" busy={busy} disabled={!d.narration || dr <= 0 || Math.abs(dr - cr) > 0.001} onClick={() => save(true)}>
          {alterId ? 'Reverse and post' : 'Post'}
        </Btn>
      </div>
    </div>
  );
}

export function VoucherDetail() {
  const { id } = useParams();
  const q = useQ<any>(['voucher', id], `/accounting/vouchers/${id}`);
  const { can } = useAuth();
  const nav = useNavigate();
  const [rev, setRev] = useState(false);
  const ref = useEnter(q.data?.status);
  const postM = useM(() => post(`/accounting/vouchers/${id}/post`), { ok: 'Posted', onDone: () => q.refetch() });
  const delM = useM(() => del(`/accounting/vouchers/${id}`), { ok: 'Draft deleted', onDone: () => nav('/staff/accounting/vouchers') });
  const revM = useM((reason: string) => post<{ id: string; entryNo: string }>(`/accounting/vouchers/${id}/reverse`, { reason }), { ok: (r) => `Reversed by ${r.entryNo}`, onDone: (r) => (setRev(false), nav(`/staff/accounting/vouchers/${r.id}`)) });
  return (
    <Loading q={q}>
      {() => {
        const v = q.data;
        const manual = !v.sourceType || ['voucher', 'opening'].includes(v.sourceType);
        const dr = v.lines.reduce((a: number, l: any) => a + Number(l.debit), 0);
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb" data-a><Link to="/staff/accounting/vouchers">Vouchers</Link> / {v.entryNo}</div>
            <PageHead title={`${v.entryNo} · ${VTYPES[v.entryType]?.name}`} sub={`${date(v.entryDate)} · ${v.narration}${v.party ? ` · ${v.party}` : ''}`}>
              <Pill s={v.status} />
              {v.status === 'draft' && can('accounting', 'approve') && <Btn kind="g" icon="check" busy={postM.isPending} onClick={() => postM.mutate(undefined)}>Post</Btn>}
              {v.status === 'draft' && can('accounting', 'delete') && manual && <Btn kind="d" icon="trash" onClick={() => delM.mutate(undefined)}>Delete draft</Btn>}
              {v.status === 'posted' && !v.reversedBy && v.entryType !== 'reversal' && manual && can('accounting', 'approve') && (
                <>
                  <Btn icon="edit" onClick={() => nav(`/staff/accounting/vouchers/new?alter=${v.id}`)}>Alter</Btn>
                  <Btn kind="d" icon="refresh" onClick={() => setRev(true)}>Reverse</Btn>
                </>
              )}
              <Btn icon="print" onClick={() => window.print()}>Print</Btn>
            </PageHead>
            {(v.reversedBy || v.reversalOfId || v.amendedFromId || v.amendedBy) && (
              <div className="card" data-a style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}>
                {v.reversedBy && <div>Reversed by <Link to={`/staff/accounting/vouchers/${v.reversedBy.id}`}>{v.reversedBy.entryNo}</Link></div>}
                {v.reversalOfId && <div>This reverses <Link to={`/staff/accounting/vouchers/${v.reversalOfId}`}>{v.reference}</Link></div>}
                {v.amendedFromId && <div>Corrected version of <Link to={`/staff/accounting/vouchers/${v.amendedFromId}`}>the original voucher</Link></div>}
                {v.amendedBy && <div>Replaced by <Link to={`/staff/accounting/vouchers/${v.amendedBy.id}`}>{v.amendedBy.entryNo}</Link></div>}
              </div>
            )}
            {!manual && <p className="mut" data-a>Posted automatically from {label(v.sourceType)}. Change it from the {label(v.sourceType)} itself.</p>}
            <Card flat>
              <div className="tw">
                <table>
                  <thead><tr><th>#</th><th>Ledger</th><th>Memo</th><th className="r">Debit</th><th className="r">Credit</th></tr></thead>
                  <tbody>
                    {v.lines.map((l: any) => (
                      <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.accountId}`)}>
                        <td>{l.lineNo}</td>
                        <td>{l.accountCode} · {l.accountName}</td>
                        <td className="mut">{l.memo ?? ''}{l.originalCurrency ? ` (${money(l.originalAmount, l.originalCurrency)} @ ${l.fxRate})` : ''}</td>
                        <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td>
                        <td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                      </tr>
                    ))}
                    <tr className="tot"><td colSpan={3}>Total</td><td className="r">{amt(dr)}</td><td className="r">{amt(dr)}</td></tr>
                  </tbody>
                </table>
              </div>
            </Card>
            {rev && <ReasonModal title={`Reverse ${v.entryNo}`} action="Post reversal" busy={revM.isPending} onClose={() => setRev(false)} onSubmit={(r) => revM.mutate(r)} />}
          </div>
        );
      }}
    </Loading>
  );
}

// ---------- ledgers ----------

export function Ledgers() {
  const q = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const [edit, setEdit] = useState<Ledger | null | 'new'>(null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data);
  const types = ['asset', 'liability', 'equity', 'income', 'expense'];
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Ledgers" sub="The chart of accounts. Ledgers stay editable; posted vouchers keep their history.">
        {can('accounting', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New ledger</Btn>}
      </PageHead>
      <Card flat>
        <Loading q={q}>
          {() => (
            <div className="tw">
              <table>
                <thead><tr><th>Code</th><th>Ledger</th><th>Group</th><th className="r">Opening</th><th className="r">Balance</th><th /></tr></thead>
                <tbody>
                  {types.map((t) => (
                    <Fragment key={t}>
                      <tr className="grp"><td colSpan={6}>{label(t)}</td></tr>
                      {q.data!.filter((l) => l.type === t).map((l) => (
                        <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)} style={{ opacity: l.isActive ? 1 : 0.5 }}>
                          <td>{l.code}</td>
                          <td>
                            <b>{l.name}</b> {l.cashBank && <span className={`pill ${l.cashBank.kind === 'cash' ? 'ok' : 'in'}`}>{l.cashBank.kind}</span>} {l.isControl && <span className="pill mu">Control</span>}
                          </td>
                          <td>{l.groupName}</td>
                          <td className="r">{amt(l.openingBalance)}</td>
                          <td className="r"><b>{amt(l.balance)}</b> {l.nature}</td>
                          <td onClick={(e) => e.stopPropagation()}>{can('accounting', 'edit') && <Btn small kind="ghost" icon="edit" onClick={() => setEdit(l)}>Edit</Btn>}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Loading>
      </Card>
      {edit && <LedgerModal l={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => (setEdit(null), q.refetch())} />}
    </div>
  );
}

function LedgerModal({ l, onClose, onDone }: { l: Ledger | null; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ code: l?.code ?? '', name: l?.name ?? '', type: l?.type ?? 'expense', groupName: l?.groupName ?? 'General', openingBalance: l?.openingBalance ?? '0', currency: l?.currency ?? 'USD', kind: l?.cashBank?.kind ?? '', bankName: l?.cashBank?.bankName ?? '', last4: l?.cashBank?.last4 ?? '', isActive: l?.isActive ?? true });
  const m = useM(
    () =>
      l
        ? patch(`/accounting/ledgers/${l.id}`, { code: v.code, name: v.name, groupName: v.groupName, openingBalance: v.openingBalance, isActive: v.isActive, ...(l.cashBank ? { bankName: v.bankName || null, last4: v.last4 || null } : {}) })
        : post('/accounting/ledgers', { code: v.code, name: v.name, type: v.kind ? 'asset' : v.type, groupName: v.groupName, openingBalance: v.openingBalance, currency: v.currency, cashBank: v.kind ? { kind: v.kind, bankName: v.bankName || null, last4: v.last4 || null } : null }),
    { ok: 'Ledger saved', onDone },
  );
  return (
    <Modal title={l ? `Edit ${l.name}` : 'New ledger'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Code"><input value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} inputMode="numeric" /></Field>
        <Field label="Name"><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        {!l && (
          <Field label="Cash or bank">
            <Select value={v.kind} onChange={(x) => setV({ ...v, kind: x })} options={[{ value: 'cash', label: 'Cash account' }, { value: 'bank', label: 'Bank account' }]} placeholder="Neither" />
          </Field>
        )}
        {!l && !v.kind && (
          <Field label="Type">
            <Select value={v.type} onChange={(x) => setV({ ...v, type: x })} options={['asset', 'liability', 'equity', 'income', 'expense'].map((t) => ({ value: t, label: label(t) }))} />
          </Field>
        )}
        <Field label="Group"><input value={v.groupName} onChange={(e) => setV({ ...v, groupName: e.target.value })} /></Field>
        <Field label="Opening balance" hint="On the ledger's normal side; negative for the other side"><input inputMode="decimal" value={v.openingBalance} onChange={(e) => setV({ ...v, openingBalance: e.target.value })} /></Field>
        {!l && <Field label="Currency"><Select value={v.currency} onChange={(x) => setV({ ...v, currency: x })} options={['USD', 'ETB'].map((c) => ({ value: c, label: c }))} /></Field>}
        {(v.kind === 'bank' || l?.cashBank?.kind === 'bank') && (
          <>
            <Field label="Bank name"><input value={v.bankName} onChange={(e) => setV({ ...v, bankName: e.target.value })} /></Field>
            <Field label="Account last 4"><input value={v.last4} maxLength={4} onChange={(e) => setV({ ...v, last4: e.target.value })} /></Field>
          </>
        )}
        {l && !l.isControl && (
          <Field label="Status">
            <label className="check" style={{ height: 44 }}><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Active</label>
          </Field>
        )}
      </div>
    </Modal>
  );
}

export function LedgerStatement() {
  const { id } = useParams();
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(today());
  const q = useQ<any>(['statement', id], `/accounting/ledgers/${id}/statement`, { from, to });
  const nav = useNavigate();
  const ref = useEnter(q.data?.ledger?.id);
  return (
    <Loading q={q}>
      {() => {
        const s = q.data;
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb" data-a><Link to={s.ledger.cashBank ? '/staff/accounting/cash-bank' : '/staff/accounting/ledgers'}>{s.ledger.cashBank ? 'Cash and bank' : 'Ledgers'}</Link> / {s.ledger.code}</div>
            <PageHead title={s.ledger.name} sub={`${s.ledger.code} · ${s.ledger.groupName} · ${label(s.ledger.type)}`}>
              <ExportButtons path={`/accounting/ledgers/${id}/statement`} name={`ledger-${s.ledger.code}-${from}-${to}`} query={{ from, to }} />
            </PageHead>
            <div className="toolbar" data-a><DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} /></div>
            <div className="kpis">
              <Kpi icon="book" tone="p" value={`${amt(s.opening)} ${s.ledger.nature}`} label="Opening balance" />
              <Kpi icon="right" tone="g" value={amt(s.totalDebit)} label="Debits" />
              <Kpi icon="left" tone="c" value={amt(s.totalCredit)} label="Credits" />
              <Kpi icon="check" tone="v" value={`${amt(s.closing)} ${s.ledger.nature}`} label="Closing balance" />
            </div>
            <Card flat>
              <div className="tw">
                <table>
                  <thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th className="r">Debit</th><th className="r">Credit</th><th className="r">Balance</th></tr></thead>
                  <tbody>
                    <tr className="grp"><td colSpan={5}>Opening balance</td><td className="r">{amt(s.opening)}</td></tr>
                    {s.lines.map((l: any, i: number) => (
                      <tr key={i} className="cl" onClick={() => nav(`/staff/accounting/vouchers/${l.entryId}`)}>
                        <td>{date(l.date)}</td>
                        <td>{l.entryNo}<div className="mut" style={{ fontSize: 11 }}>{l.typeName}</div></td>
                        <td>{l.against}<div className="mut" style={{ fontSize: 12 }}>{l.narration}</div></td>
                        <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td>
                        <td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                        <td className="r">{amt(l.balance)}</td>
                      </tr>
                    ))}
                    <tr className="tot"><td colSpan={3}>Closing balance</td><td className="r">{amt(s.totalDebit)}</td><td className="r">{amt(s.totalCredit)}</td><td className="r">{amt(s.closing)}</td></tr>
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        );
      }}
    </Loading>
  );
}

export function CashBank() {
  const q = useQ<Ledger[]>(['cash-bank'], '/accounting/cash-bank');
  const nav = useNavigate();
  const { can } = useAuth();
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Cash and bank" sub="Open a book to see every receipt, payment and contra.">
        {can('accounting', 'create') && (
          <>
            <Btn kind="g" icon="plus" onClick={() => nav('/staff/accounting/vouchers/new?type=cash_receipt')}>Receipt</Btn>
            <Btn kind="d" icon="plus" onClick={() => nav('/staff/accounting/vouchers/new?type=bank_payment')}>Payment</Btn>
            <Btn kind="w" icon="swap" onClick={() => nav('/staff/accounting/vouchers/new?type=contra')}>Contra</Btn>
          </>
        )}
      </PageHead>
      <Loading q={q}>
        {() => (
          <div className="cg">
            {q.data!.map((l) => (
              <div key={l.id} className="card" data-a style={{ cursor: 'pointer' }} onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)}>
                <div className="who">
                  <span className={`av lg ${l.cashBank!.kind === 'cash' ? 'bg-g' : 'bg-c'}`}><Icon n={l.cashBank!.kind === 'cash' ? 'money' : 'bank'} /></span>
                  <div>
                    <b>{l.name}</b>
                    <small>{l.cashBank!.bankName ?? (l.cashBank!.kind === 'cash' ? 'Cash book' : 'Bank book')}{l.cashBank!.last4 ? ` ·· ${l.cashBank!.last4}` : ''}</small>
                  </div>
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 14 }}>{money(l.balance, l.currency)}</div>
                <div className="mut" style={{ fontSize: 12 }}>In {amt(l.totalDebit)} · Out {amt(l.totalCredit)}</div>
              </div>
            ))}
          </div>
        )}
      </Loading>
    </div>
  );
}

// ---------- bills, vendors ----------

export function Bills() {
  const [tab, setTab] = useState<'bills' | 'vendors'>('bills');
  const bills = useQ<any[]>(['bills'], '/accounting/bills');
  const vendors = useQ<any[]>(['vendors'], '/accounting/vendors');
  const [modal, setModal] = useState<'' | 'bill' | 'vendor'>('');
  const [pay, setPay] = useState<any>(null);
  const [voidB, setVoidB] = useState<any>(null);
  const { can } = useAuth();
  const ref = useEnter(tab);
  const voidM = useM((r: string) => post(`/accounting/bills/${voidB.id}/void`, { reason: r }), { ok: 'Bill voided', onDone: () => (setVoidB(null), bills.refetch()) });
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Bills and vendors" sub="Vendor bills post a purchase voucher to accounts payable. Bills for a candidate also become billable costs.">
        {can('accounting', 'create') && (
          <>
            <Btn kind="p" icon="plus" onClick={() => setModal('bill')}>New bill</Btn>
            <Btn kind="s" icon="plus" onClick={() => setModal('vendor')}>New vendor</Btn>
          </>
        )}
      </PageHead>
      <Tabs value={tab} onChange={setTab} items={[['bills', 'Bills'], ['vendors', 'Vendors']]} />
      <Card flat>
        {tab === 'bills' ? (
          <Loading q={bills}>
            {() =>
              bills.data!.length === 0 ? <Empty icon="doc" title="No bills" /> : (
                <div className="tw">
                  <table>
                    <thead><tr><th>Bill</th><th>Vendor</th><th>Expense</th><th>Candidate</th><th>Due</th><th>Status</th><th className="r">Amount</th><th /></tr></thead>
                    <tbody>
                      {bills.data!.map((b) => (
                        <tr key={b.id}>
                          <td><b>{b.billNo}</b><div className="mut" style={{ fontSize: 11 }}>{b.entryNo}{b.paymentEntryNo ? ` · ${b.paymentEntryNo}` : ''}</div></td>
                          <td>{b.vendor}</td>
                          <td>{b.expenseLedger}</td>
                          <td>{b.candidateName ?? '–'}</td>
                          <td>{date(b.dueDate)}</td>
                          <td><Pill s={b.overdue ? 'overdue' : b.status} /></td>
                          <td className="r">{amt(b.amount)}</td>
                          <td>
                            {b.status === 'open' && can('accounting', 'create') && <Btn small kind="g" onClick={() => setPay(b)}>Pay</Btn>}
                            {b.status === 'open' && can('accounting', 'delete') && <Btn small kind="ghost" onClick={() => setVoidB(b)}>Void</Btn>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Loading>
        ) : (
          <Loading q={vendors}>
            {() =>
              vendors.data!.length === 0 ? <Empty icon="briefcase" title="No vendors" /> : (
                <div className="tw">
                  <table>
                    <thead><tr><th>Vendor</th><th>Service</th><th>Phone</th><th>Email</th><th>Status</th></tr></thead>
                    <tbody>{vendors.data!.map((v) => <tr key={v.id}><td><b>{v.name}</b></td><td>{v.service ?? '–'}</td><td>{v.phone ?? '–'}</td><td>{v.email ?? '–'}</td><td><Pill s={v.status} /></td></tr>)}</tbody>
                  </table>
                </div>
              )
            }
          </Loading>
        )}
      </Card>
      {modal === 'vendor' && <VendorModal onClose={() => setModal('')} onDone={() => (setModal(''), vendors.refetch())} />}
      {modal === 'bill' && <BillModal vendors={vendors.data ?? []} onClose={() => setModal('')} onDone={() => (setModal(''), bills.refetch())} />}
      {pay && <PayBill b={pay} onClose={() => setPay(null)} onDone={() => (setPay(null), bills.refetch())} />}
      {voidB && <ReasonModal title={`Void ${voidB.billNo}`} action="Void bill" busy={voidM.isPending} onClose={() => setVoidB(null)} onSubmit={(r) => voidM.mutate(r)} />}
    </div>
  );
}

function VendorModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ name: '', service: '', phone: '', email: '' });
  const m = useM(() => post('/accounting/vendors', { name: v.name, service: v.service || null, phone: v.phone || null, email: v.email || null }), { ok: 'Vendor added', onDone });
  return (
    <Modal title="New vendor" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        {(['name', 'service', 'phone', 'email'] as const).map((k) => <Field key={k} label={label(k)}><input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}
      </div>
    </Modal>
  );
}

function BillModal({ vendors, onClose, onDone }: { vendors: any[]; onClose: () => void; onDone: () => void }) {
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const ref = useQ<{ costCategories: Array<{ code: string; name: string }> }>(['reference'], '/reference');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const [v, setV] = useState({ vendorId: '', expenseAccountId: '', billDate: today(), dueDate: '', amount: '', candidateId: '', costCategory: '', notes: '', attachmentFileId: '' });
  const m = useM(() => post('/accounting/bills', { ...v, dueDate: v.dueDate || undefined, candidateId: v.candidateId || null, costCategory: v.costCategory || null, notes: v.notes || null, attachmentFileId: v.attachmentFileId || null }), { ok: 'Bill posted', onDone });
  return (
    <Modal wide title="New vendor bill" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Post bill</Btn>}>
      <div className="fg">
        <Field label="Vendor"><Select value={v.vendorId} onChange={(x) => setV({ ...v, vendorId: x })} options={vendors.map((x) => ({ value: x.id, label: x.name }))} placeholder="Choose" /></Field>
        <Field label="Expense ledger"><Select value={v.expenseAccountId} onChange={(x) => setV({ ...v, expenseAccountId: x })} options={(ledgers.data ?? []).filter((l) => l.type === 'expense').map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))} placeholder="Choose" /></Field>
        <Field label="Amount (USD)"><input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Bill date"><input type="date" value={v.billDate} onChange={(e) => setV({ ...v, billDate: e.target.value })} /></Field>
        <Field label="Due date" hint="Default 30 days"><input type="date" value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></Field>
        <Field label="For candidate"><Select value={v.candidateId} onChange={(x) => setV({ ...v, candidateId: x })} options={(cands.data?.items ?? []).map((c) => ({ value: c.id, label: `${c.fullName} · ${c.refNo}` }))} placeholder="Not for a candidate" /></Field>
        {v.candidateId && <Field label="Cost type (to bill the client)"><Select value={v.costCategory} onChange={(x) => setV({ ...v, costCategory: x })} options={(ref.data?.costCategories ?? []).map((c) => ({ value: c.code, label: c.name }))} placeholder="Do not bill" /></Field>}
        <Field label="Notes" span><input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
      <FileDrop kind="receipt" accept="image/*,application/pdf" label="Bill copy" previewId={v.attachmentFileId || null} onUploaded={(id) => setV((x) => ({ ...x, attachmentFileId: id }))} />
    </Modal>
  );
}

function PayBill({ b, onClose, onDone }: { b: any; onClose: () => void; onDone: () => void }) {
  const cb = useQ<Ledger[]>(['cash-bank'], '/accounting/cash-bank');
  const [v, setV] = useState({ paidOn: today(), paidFromAccountId: '', reference: '' });
  const m = useM(() => post<{ entryNo: string }>(`/accounting/bills/${b.id}/pay`, { ...v, reference: v.reference || null }), { ok: (r) => `Paid (${r.entryNo})`, onDone });
  return (
    <Modal title={`Pay ${b.billNo}`} onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!v.paidFromAccountId} onClick={() => m.mutate(undefined)}>Pay {money(b.amount)}</Btn>}>
      <div className="fg">
        <Field label="Paid on"><input type="date" value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
        <Field label="Paid from"><Select value={v.paidFromAccountId} onChange={(x) => setV({ ...v, paidFromAccountId: x })} options={(cb.data ?? []).map((l) => ({ value: l.id, label: l.name }))} placeholder="Cash or bank" /></Field>
        <Field label="Reference"><input value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

// ---------- reconciliation ----------

export function Reconciliation() {
  const list = useQ<any[]>(['recons'], '/accounting/reconciliations');
  const cb = useQ<Ledger[]>(['cash-bank'], '/accounting/cash-bank');
  const [open, setOpen] = useState<string | null>(null);
  const [start, setStart] = useState({ accountId: '', statementDate: today(), statementBalance: '' });
  const { can } = useAuth();
  const ref = useEnter(open);
  const startM = useM(() => post<{ id: string }>('/accounting/reconciliations', start), { ok: 'Reconciliation started', onDone: (r) => (list.refetch(), setOpen(r.id)) });
  if (open) return <ReconDetail id={open} onBack={() => (setOpen(null), list.refetch())} />;
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Bank reconciliation" sub="Tick the book entries that appear on the bank statement until the difference is zero." />
      {can('accounting', 'create') && (
        <Card title="Start a reconciliation">
          <div className="fg">
            <Field label="Bank"><Select value={start.accountId} onChange={(x) => setStart({ ...start, accountId: x })} options={(cb.data ?? []).filter((l) => l.cashBank?.kind === 'bank').map((l) => ({ value: l.id, label: l.name }))} placeholder="Choose" /></Field>
            <Field label="Statement date"><input type="date" value={start.statementDate} onChange={(e) => setStart({ ...start, statementDate: e.target.value })} /></Field>
            <Field label="Statement closing balance"><input inputMode="decimal" value={start.statementBalance} onChange={(e) => setStart({ ...start, statementBalance: e.target.value })} /></Field>
            <div style={{ alignSelf: 'end' }}><Btn kind="p" busy={startM.isPending} disabled={!start.accountId || !start.statementBalance} onClick={() => startM.mutate(undefined)}>Start</Btn></div>
          </div>
        </Card>
      )}
      <Card flat>
        <Loading q={list}>
          {() =>
            list.data!.length === 0 ? <Empty icon="bank" title="No reconciliations yet" /> : (
              <div className="tw">
                <table>
                  <thead><tr><th>Bank</th><th>Statement date</th><th className="r">Statement</th><th className="r">Book</th><th className="r">Difference</th><th>Status</th></tr></thead>
                  <tbody>
                    {list.data!.map((r) => (
                      <tr key={r.id} className="cl" onClick={() => setOpen(r.id)}>
                        <td>{r.account}</td><td>{date(r.statementDate)}</td><td className="r">{amt(r.statementBalance)}</td><td className="r">{amt(r.bookBalance)}</td><td className="r">{amt(r.difference)}</td><td><Pill s={r.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
    </div>
  );
}

function ReconDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const q = useQ<any>(['recon', id], `/accounting/reconciliations/${id}`);
  const { can } = useAuth();
  const match = useM((v: { lineIds: string[]; matched: boolean }) => post(`/accounting/reconciliations/${id}/match`, v), { onDone: () => q.refetch() });
  const done = useM(() => post(`/accounting/reconciliations/${id}/complete`), { ok: 'Reconciliation completed', onDone: onBack });
  return (
    <Loading q={q}>
      {() => {
        const r = q.data;
        const open = r.status === 'open';
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <PageHead title={`Reconcile to ${date(r.statementDate)}`} crumb={<a onClick={onBack} style={{ cursor: 'pointer' }}>Bank reconciliation</a>}>
              {open && can('accounting', 'approve') && <Btn kind="g" icon="check" busy={done.isPending} disabled={Number(r.difference) !== 0} onClick={() => done.mutate(undefined)}>Complete</Btn>}
            </PageHead>
            <div className="kpis">
              <Kpi icon="bank" tone="c" value={amt(r.statementBalance)} label="Statement balance" />
              <Kpi icon="book" tone="p" value={amt(r.bookBalance)} label="Book balance" />
              <Kpi icon="clock" tone="a" value={amt(r.unclearedDeposits)} label="Uncleared deposits" />
              <Kpi icon="clock" tone="v" value={amt(r.unclearedPayments)} label="Uncleared payments" />
              <Kpi icon={Number(r.difference) === 0 ? 'check' : 'alert'} tone={Number(r.difference) === 0 ? 'g' : 'r'} value={amt(r.difference)} label="Difference" />
            </div>
            <Card flat>
              <div className="tw">
                <table>
                  <thead><tr><th>On statement</th><th>Date</th><th>Voucher</th><th>Narration</th><th className="r">Deposit</th><th className="r">Payment</th></tr></thead>
                  <tbody>
                    {r.lines.map((l: any) => (
                      <tr key={l.lineId}>
                        <td><input type="checkbox" disabled={!open} checked={l.matched} onChange={(e) => match.mutate({ lineIds: [l.lineId], matched: e.target.checked })} aria-label="Matched" /></td>
                        <td>{date(l.date)}</td><td>{l.entryNo}</td><td>{l.narration}</td>
                        <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td><td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        );
      }}
    </Loading>
  );
}
