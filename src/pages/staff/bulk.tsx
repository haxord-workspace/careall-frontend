import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Btn, DateInput, Field, PageHead, Select, Tabs, useQ, useToast } from '../../components/ui';
import { post } from '../../lib/api';
import { amt, label, today } from '../../lib/format';
import { BOOK_UNDERS, bookKind, type Ledger } from './accounting';
import { CostCentreSelect, useCostCentres } from './costcentres';

/*
 * Multiple entry: type several rows in one sheet and save them together.
 * The API saves all rows or none; an error names the row ("Row 3: ...") and that row is highlighted.
 */

const okAmt = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim()) && Number(s) > 0;
const rowOf = (msg: string) => Number(/^Row (\d+):/.exec(msg)?.[1] ?? 0);

// ---------- vouchers and invoices ----------

/** One kind of entry per sheet: the tab at the top decides what every row is. */
type Kind = 'receipt' | 'payment' | 'journal' | 'invoice';
type VRow = { date: string; accountId: string; creditId: string; candidateId: string; amount: string; narration: string; cc: string };
const blankV = (from?: Partial<VRow>): VRow => ({ date: from?.date ?? today(), accountId: '', creditId: '', candidateId: '', amount: '', narration: '', cc: from?.cc ?? '' });
const KINDS: Array<[Kind, string]> = [['receipt', 'Receipts'], ['payment', 'Payments'], ['journal', 'Journal entries'], ['invoice', 'Invoices']];
const COLS: Record<Kind, string> = {
  receipt: '26px 150px minmax(0, 1.3fr) minmax(0, 1.1fr) 120px minmax(0, 1.2fr) minmax(0, 1fr) 34px',
  payment: '26px 150px minmax(0, 1.3fr) minmax(0, 1.1fr) 120px minmax(0, 1.2fr) minmax(0, 1fr) 34px',
  journal: '26px 150px minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(0, 1fr) 120px minmax(0, 1.2fr) 34px',
  invoice: '26px 150px minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 1fr) 120px minmax(0, 1.2fr) 34px',
};
const asKind = (k: string | null): Kind => (k === 'receipt' || k === 'payment' || k === 'journal' || k === 'invoice' ? k : 'receipt');

/**
 * Multiple entry: receipts, payments, journal entries or invoices, one kind at a time. The date (and the cash or bank
 * ledger for receipts and payments) is set once at the top; each row has its own ledger, candidate, amount and narration.
 */
export function VoucherBulk() {
  // ?kind=receipt|payment|journal|invoice opens that tab; ?book=cash|bank preselects the book when there is one of that kind.
  const [sp, setSp] = useSearchParams();
  const kind = asKind(sp.get('kind'));
  const book = sp.get('book');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const ccOpts = useCostCentres();
  const [date, setDate] = useState(today());
  const [cbId, setCbId] = useState('');
  const [rows, setRows] = useState<VRow[]>(() => [0, 1, 2, 3, 4].map(() => blankV()));
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(0);
  const toast = useToast();
  const nav = useNavigate();

  const active = (ledgers.data ?? []).filter((l) => l.isActive);
  const books = active.filter((l) => l.cashBank);
  useEffect(() => {
    if (book !== 'cash' && book !== 'bank') return;
    const mine = books.filter((l) => l.cashBank?.kind === book);
    if (mine.length === 1) setCbId((c) => c || mine[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledgers.data, book]);
  const opt = (xs: Ledger[]) => xs.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}`, hint: l.groupName }));
  const others = opt(active.filter((l) => !l.cashBank));
  const all = opt(active);
  const billTo = opt(active.filter((l) => l.type === 'asset' && !l.cashBank));
  const candOpts = (cands.data?.items ?? []).map((c) => ({ value: c.id, label: c.fullName, hint: c.refNo }));
  const isVoucher = kind !== 'invoice';
  const needsBook = kind === 'receipt' || kind === 'payment';

  const set = (i: number, patch: Partial<VRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // The top date fills every row that still has the old top date; a row can keep its own.
  const setTopDate = (d: string) => {
    setRows((rs) => rs.map((r) => (r.date === date ? { ...r, date: d } : r)));
    setDate(d);
  };
  const used = (r: VRow) => Boolean(r.accountId || r.creditId || r.amount.trim() || r.candidateId || r.narration.trim());
  const filled = rows.map((r, i) => ({ r, i })).filter(({ r }) => used(r));
  const problem = (r: VRow) =>
    !r.date ? 'Enter the date'
    : !r.accountId ? (kind === 'journal' ? 'Choose the debit ledger' : kind === 'invoice' ? 'Choose the bill-to ledger' : 'Choose the ledger')
    : kind === 'journal' && !r.creditId ? 'Choose the credit ledger'
    : kind === 'journal' && r.creditId === r.accountId ? 'Debit and credit must be different ledgers'
    : !okAmt(r.amount) ? 'Enter the amount'
    : '';
  const firstProblem = filled.find(({ r }) => problem(r));
  const bookMissing = needsBook && filled.length > 0 && !cbId;
  const total = filled.reduce((a, { r }) => a + (okAmt(r.amount) ? Number(r.amount) : 0), 0);
  const canSave = filled.length > 0 && !firstProblem && !bookMissing;

  function switchKind(k: Kind) {
    if (k === kind) return;
    if (filled.length && !window.confirm('Switching clears the rows you have typed. Continue?')) return;
    setRows([0, 1, 2, 3, 4].map(() => blankV({ date })));
    setBad(0);
    const next = new URLSearchParams(sp);
    next.set('kind', k);
    setSp(next, { replace: true });
  }

  const ccName = (id: string) => ccOpts.find((o) => o.value === id)?.label.replace(/ \(off\)$/, '') ?? '';
  async function save(postIt: boolean) {
    if (!canSave) return;
    setBusy(true);
    setBad(0);
    try {
      if (kind === 'invoice') {
        const items = filled.map(({ r }) => {
          const l = active.find((x) => x.id === r.accountId);
          return {
            candidateId: r.candidateId || null,
            organisationId: l?.organisationId ?? null,
            customerName: l?.organisationId ? null : (l?.name ?? null),
            issueDate: r.date,
            dueDate: null,
            applyTax: false,
            costCentreId: r.cc || null,
            notes: null,
            receivableAccountId: r.accountId,
            lines: [{ description: r.narration.trim() || ccName(r.cc) || 'Services', accountId: null, quantity: '1', rate: r.amount.trim(), costCentreId: r.cc || null, costId: null }],
          };
        });
        const res = await post<{ created: number }>('/invoices/general/bulk', { items });
        toast(`${res.created} draft invoices created`);
        nav('/staff/accounting/invoices?status=draft');
        return;
      }
      const kindOfBook = books.find((b) => b.id === cbId)?.cashBank?.kind ?? 'cash';
      const items = filled.map(({ r }) => {
        const a = r.amount.trim();
        const c = r.candidateId || null;
        const memo = r.narration.trim() || null;
        let lines;
        let type: string;
        if (kind === 'journal') {
          type = 'journal';
          lines = [
            { accountId: r.accountId, candidateId: c, memo, costCentreId: r.cc || null, debit: a, credit: '0' },
            { accountId: r.creditId, candidateId: c, memo, costCentreId: r.cc || null, debit: '0', credit: a },
          ];
        } else {
          type = `${kindOfBook}_${kind}`;
          const bk = { accountId: cbId, candidateId: c, memo: null, costCentreId: null };
          const other = { accountId: r.accountId, candidateId: c, memo, costCentreId: r.cc || null };
          lines = kind === 'receipt' ? [{ ...bk, debit: a, credit: '0' }, { ...other, debit: '0', credit: a }] : [{ ...other, debit: a, credit: '0' }, { ...bk, debit: '0', credit: a }];
        }
        return { type, date: r.date, narration: r.narration.trim(), reference: null, party: null, lines, post: postIt };
      });
      const res = await post<{ created: number }>('/accounting/vouchers/bulk', { items });
      toast(`${res.created} vouchers ${postIt ? 'posted' : 'saved as drafts'}`);
      nav('/staff/accounting/vouchers');
    } catch (e) {
      const msg = (e as Error).message;
      const n = rowOf(msg);
      // The API numbers the rows it received; map back to the sheet row.
      setBad(n && filled[n - 1] ? filled[n - 1].i + 1 : 0);
      toast(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  const ledgerHead = kind === 'receipt' ? 'Ledger (received from)' : kind === 'payment' ? 'Ledger (paid to)' : 'Debit ledger';
  const cols = { ['--bk-cols' as string]: COLS[kind] } as React.CSSProperties;
  const head =
    kind === 'invoice' ? ['Candidate', 'Bill to ledger', 'Cost centre', 'Amount', 'Narration']
    : kind === 'journal' ? ['Debit ledger', 'Credit ledger', 'Candidate', 'Amount', 'Narration']
    : [ledgerHead, 'Candidate', 'Amount', 'Narration', 'Cost centre'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="crumb"><Link to={isVoucher ? '/staff/accounting/vouchers' : '/staff/accounting/invoices'}>{isVoucher ? 'Vouchers' : 'Invoices'}</Link> / Multiple entry</div>
      <PageHead title="Multiple entry" sub="One kind of entry at a time. Empty rows are skipped. If one row has a mistake, nothing is saved until it is fixed." />
      <div className="card bk">
        <div className="bk-top">
          <Tabs value={kind} onChange={switchKind} items={KINDS} />
          <Field label="Date for every row (a row can have its own)">
            <DateInput value={date} onChange={(e) => setTopDate(e.target.value)} />
          </Field>
          {needsBook && (
            <Field label={kind === 'receipt' ? 'Received into (cash or bank) *' : 'Paid from (cash or bank) *'}>
              <Select value={cbId} onChange={setCbId} placeholder="Choose cash or bank" options={opt(books)} />
            </Field>
          )}
        </div>
        <div className="bk-row bk-v bk-h" style={cols}>
          <span>#</span><span>Date</span>
          {head.map((h) => <span key={h} className={h === 'Amount' ? 'r' : undefined}>{h}</span>)}
          <span />
        </div>
        {rows.map((r, i) => {
          const err = (used(r) && problem(r)) || '';
          const n = i + 1;
          const ledger = (ph: string, options: Array<{ value: string; label: string }>) => (
            <Select className="inp" value={r.accountId} onChange={(x) => set(i, { accountId: x })} aria-label={`Row ${n} ${ph.toLowerCase()}`} placeholder={ph} options={options} />
          );
          const cand = <Select className="inp" value={r.candidateId} onChange={(x) => set(i, { candidateId: x })} aria-label={`Row ${n} candidate`} placeholder="No candidate" options={candOpts} />;
          const amount = <input className="inp" inputMode="decimal" placeholder="0.00" style={{ textAlign: 'right' }} aria-label={`Row ${n} amount`} value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} />;
          const narr = <input className="inp" placeholder="Narration (optional)" aria-label={`Row ${n} narration`} value={r.narration} onChange={(e) => set(i, { narration: e.target.value })} />;
          const cc = <CostCentreSelect className="inp" value={r.cc} onChange={(x) => set(i, { cc: x })} label={`Row ${n} cost centre`} />;
          return (
            <div key={i} className={`bk-row bk-v ${bad === n ? 'bk-bad' : ''}`} style={cols}>
              <span className="bk-n">{n}</span>
              <DateInput value={r.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`Row ${n} date`} />
              {kind === 'invoice' ? (
                <>{cand}{ledger('Bill to ledger', billTo)}{cc}{amount}{narr}</>
              ) : kind === 'journal' ? (
                <>
                  {ledger('Debit ledger', all)}
                  <Select className="inp" value={r.creditId} onChange={(x) => set(i, { creditId: x })} aria-label={`Row ${n} credit ledger`} placeholder="Credit ledger" options={all} />
                  {cand}{amount}{narr}
                </>
              ) : (
                <>{ledger(kind === 'receipt' ? 'Received from' : 'Paid to', others)}{cand}{amount}{narr}{cc}</>
              )}
              {rows.length > 1 ? <Btn small kind="ghost" icon="x" aria-label={`Remove row ${n}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} /> : <span />}
              {err && <small className="bk-err">{err}</small>}
            </div>
          );
        })}
        <div className="toolbar" style={{ gap: 8 }}>
          <Btn small kind="s" icon="plus" onClick={() => setRows([...rows, blankV({ date, cc: rows[rows.length - 1]?.cc })])}>Row</Btn>
          <Btn small kind="ghost" icon="plus" onClick={() => setRows([...rows, ...Array.from({ length: 5 }, () => blankV({ date }))])}>5 rows</Btn>
        </div>
        <div className="vf-foot">
          <span><b>{filled.length}</b> to save</span>
          <span>Total <b>{amt(total)}</b></span>
          {bookMissing ? <span className="pill bd">Choose the cash or bank ledger at the top</span> : firstProblem && <span className="pill bd">Row {firstProblem.i + 1}: {problem(firstProblem.r)}</span>}
          <div style={{ flex: 1 }} />
          {isVoucher ? (
            <>
              <Btn busy={busy} disabled={!canSave} onClick={() => save(false)}>Save all as drafts</Btn>
              <Btn kind="p" icon="check" busy={busy} disabled={!canSave} onClick={() => save(true)}>Post all</Btn>
            </>
          ) : (
            <Btn kind="p" icon="check" busy={busy} disabled={!canSave} onClick={() => save(false)}>Create {filled.length || ''} draft invoices</Btn>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- ledgers ----------

type LRow = { name: string; group: string; dr: string; cr: string };
const blankL = (from?: LRow): LRow => ({ name: '', group: from?.group ?? '', dr: '', cr: '' });
const okOpt = (s: string) => s.trim() === '' || /^\d+(\.\d{1,2})?$/.test(s.trim());
const cents = (s: string) => Math.round(Number(s || 0) * 100);

/** Several new ledgers in one sheet: name, under (group) and opening balance. */
export function LedgerBulk() {
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const unders = useQ<Array<{ name: string; type: string }>>(['unders'], '/accounting/groups');
  const [rows, setRows] = useState<LRow[]>(() => [blankL(), blankL(), blankL()]);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(0);
  const toast = useToast();
  const nav = useNavigate();

  // Every known group with its ledger type ("Under" decides the type).
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; type: string }>();
    for (const g of unders.data ?? []) m.set(g.name.toLowerCase(), { name: g.name, type: g.type });
    for (const l of ledgers.data ?? []) if (!m.has(l.groupName.toLowerCase())) m.set(l.groupName.toLowerCase(), { name: l.groupName, type: l.type });
    for (const g of BOOK_UNDERS) if (!m.has(g.toLowerCase())) m.set(g.toLowerCase(), { name: g, type: 'asset' });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [unders.data, ledgers.data]);
  const typeOf = (g: string) => groups.find((x) => x.name === g)?.type ?? '';

  const set = (i: number, patch: Partial<LRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const used = (r: LRow) => Boolean(r.name.trim() || r.dr.trim() || r.cr.trim());
  const filled = rows.map((r, i) => ({ r, i })).filter(({ r }) => used(r));
  const existing = new Set((ledgers.data ?? []).map((l) => l.name.trim().toLowerCase()));
  const names = filled.map(({ r }) => r.name.trim().toLowerCase());
  const problem = (r: LRow) => {
    const n = r.name.trim().toLowerCase();
    if (!n) return 'Enter the ledger name';
    if (existing.has(n)) return 'A ledger with this name already exists';
    if (names.filter((x) => x === n).length > 1) return 'Name used twice in this sheet';
    if (!r.group) return 'Choose the group (under)';
    if (!okOpt(r.dr) || !okOpt(r.cr)) return 'Opening balance must be an amount';
    if (r.dr.trim() && r.cr.trim()) return 'Enter the opening in Debit or Credit, not both';
    return '';
  };
  const firstProblem = filled.find(({ r }) => problem(r));

  async function save() {
    if (!filled.length || firstProblem) return;
    setBusy(true);
    setBad(0);
    try {
      const items = filled.map(({ r }) => {
        const type = typeOf(r.group);
        const debitSide = type === 'asset' || type === 'expense';
        const net = debitSide ? cents(r.dr) - cents(r.cr) : cents(r.cr) - cents(r.dr);
        const kind = bookKind(r.group);
        return { name: r.name.trim(), type, groupName: r.group, openingBalance: (net / 100).toFixed(2), cashBank: kind ? { kind, bankName: null, last4: null } : null };
      });
      const res = await post<{ created: number }>('/accounting/ledgers/bulk', { items });
      toast(`${res.created} ledgers created`);
      nav('/staff/accounting/ledgers');
    } catch (e) {
      const msg = (e as Error).message;
      const n = rowOf(msg);
      setBad(n && filled[n - 1] ? filled[n - 1].i + 1 : 0);
      toast(msg, 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="crumb"><Link to="/staff/accounting/ledgers">Ledgers</Link> / Multiple entry</div>
      <PageHead title="Multiple ledgers" sub="One ledger per row. Codes are given automatically; contact details can be added later from each ledger. Empty rows are skipped." />
      <div className="card bk">
        <div className="bk-row bk-l bk-h"><span>#</span><span>Ledger name</span><span>Under</span><span className="r">Opening Dr</span><span className="r">Opening Cr</span><span /></div>
        {rows.map((r, i) => {
          const err = (used(r) && problem(r)) || '';
          return (
            <div key={i} className={`bk-row bk-l ${bad === i + 1 ? 'bk-bad' : ''}`}>
              <span className="bk-n">{i + 1}</span>
              <input className="inp" placeholder="Ledger name" aria-label={`Row ${i + 1} name`} value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
              <Select className="inp" value={r.group} onChange={(x) => set(i, { group: x })} aria-label={`Row ${i + 1} under`} placeholder="Under" options={groups.map((g) => ({ value: g.name, label: g.name, hint: label(g.type) }))} />
              <input className="inp" inputMode="decimal" placeholder="0.00" style={{ textAlign: 'right' }} aria-label={`Row ${i + 1} opening debit`} value={r.dr} onChange={(e) => set(i, { dr: e.target.value })} />
              <input className="inp" inputMode="decimal" placeholder="0.00" style={{ textAlign: 'right' }} aria-label={`Row ${i + 1} opening credit`} value={r.cr} onChange={(e) => set(i, { cr: e.target.value })} />
              {rows.length > 1 ? <Btn small kind="ghost" icon="trash" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} /> : <span />}
              {err && <small className="bk-err">{err}</small>}
            </div>
          );
        })}
        <div className="toolbar" style={{ gap: 8 }}>
          <Btn small kind="s" icon="plus" onClick={() => setRows([...rows, blankL(rows[rows.length - 1])])}>Row</Btn>
          <Btn small kind="ghost" icon="plus" onClick={() => setRows([...rows, ...Array.from({ length: 5 }, () => blankL(rows[rows.length - 1]))])}>5 rows</Btn>
          <span className="mut" style={{ fontSize: 12.5 }}>New rows copy the group of the row above.</span>
        </div>
        <div className="vf-foot">
          <span><b>{filled.length}</b> ledgers</span>
          {firstProblem && <span className="pill bd">Row {firstProblem.i + 1}: {problem(firstProblem.r)}</span>}
          <div style={{ flex: 1 }} />
          <Btn kind="p" icon="check" busy={busy} disabled={!filled.length || Boolean(firstProblem)} onClick={save}>Create all</Btn>
        </div>
      </div>
    </div>
  );
}
