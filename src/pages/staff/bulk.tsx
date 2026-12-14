import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Btn, DateInput, PageHead, Select, useQ, useToast } from '../../components/ui';
import { post } from '../../lib/api';
import { amt, label, today } from '../../lib/format';
import { BOOK_UNDERS, bookKind, type Ledger } from './accounting';
import { CostCentreSelect } from './costcentres';

/*
 * Multiple entry: type several rows in one sheet and save them together.
 * The API saves all rows or none; an error names the row ("Row 3: ...") and that row is highlighted.
 */

const okAmt = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim()) && Number(s) > 0;
const rowOf = (msg: string) => Number(/^Row (\d+):/.exec(msg)?.[1] ?? 0);

// ---------- vouchers ----------

type VRow = { date: string; kind: 'receipt' | 'payment'; cbId: string; accountId: string; candidateId: string; amount: string; narration: string; cc: string };
const blankV = (from?: Partial<VRow>): VRow => ({ date: from?.date ?? today(), kind: from?.kind ?? 'payment', cbId: from?.cbId ?? '', accountId: '', candidateId: '', amount: '', narration: '', cc: from?.cc ?? '' });

/** Several receipts and payments in one sheet. */
export function VoucherBulk() {
  // ?kind=receipt|payment starts every row as that type; ?book=cash|bank preselects the book when there is one of that kind.
  const [sp] = useSearchParams();
  const startKind: VRow['kind'] = sp.get('kind') === 'receipt' ? 'receipt' : 'payment';
  const book = sp.get('book');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const [rows, setRows] = useState<VRow[]>(() => [0, 1, 2].map(() => blankV({ kind: startKind })));
  useEffect(() => {
    if (book !== 'cash' && book !== 'bank') return;
    const mine = (ledgers.data ?? []).filter((l) => l.isActive && l.cashBank?.kind === book);
    if (mine.length === 1) setRows((rs) => rs.map((r) => (r.cbId ? r : { ...r, cbId: mine[0].id })));
  }, [ledgers.data, book]);
  const title = sp.get('kind') === 'receipt' ? 'Multiple receipts' : sp.get('kind') === 'payment' ? 'Multiple payments' : 'Multiple entry';
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(0);
  const toast = useToast();
  const nav = useNavigate();

  const active = (ledgers.data ?? []).filter((l) => l.isActive);
  const books = active.filter((l) => l.cashBank);
  const others = active.filter((l) => !l.cashBank);
  const opt = (xs: Ledger[]) => xs.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
  const candOpts = (cands.data?.items ?? []).map((c) => ({ value: c.id, label: c.fullName, hint: c.refNo }));

  const set = (i: number, patch: Partial<VRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // A row counts once anything but the carried-over date/type/book is filled in.
  const used = (r: VRow) => Boolean(r.accountId || r.amount.trim() || r.candidateId || r.narration.trim());
  const filled = rows.map((r, i) => ({ r, i })).filter(({ r }) => used(r));
  const problem = (r: VRow) => (!r.cbId ? 'Choose cash or bank' : !r.accountId ? 'Choose the ledger' : !okAmt(r.amount) ? 'Enter the amount' : !r.date ? 'Enter the date' : '');
  const firstProblem = filled.find(({ r }) => problem(r));
  const total = filled.reduce((a, { r }) => a + (okAmt(r.amount) ? Number(r.amount) : 0), 0);
  const kindOf = (id: string) => books.find((b) => b.id === id)?.cashBank?.kind ?? 'cash';

  async function save(postIt: boolean) {
    if (!filled.length || firstProblem) return;
    setBusy(true);
    setBad(0);
    try {
      const items = filled.map(({ r }) => {
        const a = r.amount.trim();
        const c = r.candidateId || null;
        const book = { accountId: r.cbId, candidateId: c, memo: null, costCentreId: null };
        const other = { accountId: r.accountId, candidateId: c, memo: r.narration.trim() || null, costCentreId: r.cc || null };
        const lines = r.kind === 'receipt' ? [{ ...book, debit: a, credit: '0' }, { ...other, debit: '0', credit: a }] : [{ ...other, debit: a, credit: '0' }, { ...book, debit: '0', credit: a }];
        return { type: `${kindOf(r.cbId)}_${r.kind}`, date: r.date, narration: r.narration.trim(), reference: null, party: null, lines, post: postIt };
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="crumb"><Link to="/staff/accounting/vouchers">Vouchers</Link> / {title}</div>
      <PageHead title={title} sub="Type several receipts and payments, then save them together. Empty rows are skipped. If one row has a mistake, nothing is saved until it is fixed." />
      <div className="card bk">
        <div className="bk-row bk-h">
          <span>#</span><span>Date</span><span>Type</span><span>Cash or bank</span><span>Ledger</span><span>Candidate</span><span className="r">Amount</span><span>Narration</span><span>Cost centre</span><span />
        </div>
        {rows.map((r, i) => {
          const err = (used(r) && problem(r)) || '';
          return (
            <div key={i} className={`bk-row ${bad === i + 1 ? 'bk-bad' : ''}`}>
              <span className="bk-n">{i + 1}</span>
              <DateInput value={r.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`Row ${i + 1} date`} />
              <Select className="inp" value={r.kind} onChange={(x) => set(i, { kind: x as VRow['kind'] })} aria-label={`Row ${i + 1} type`} options={[{ value: 'payment', label: 'Payment' }, { value: 'receipt', label: 'Receipt' }]} />
              <Select className="inp" value={r.cbId} onChange={(x) => set(i, { cbId: x })} aria-label={`Row ${i + 1} cash or bank`} placeholder={r.kind === 'receipt' ? 'Into' : 'From'} options={opt(books)} />
              <Select className="inp" value={r.accountId} onChange={(x) => set(i, { accountId: x })} aria-label={`Row ${i + 1} ledger`} placeholder={r.kind === 'receipt' ? 'Received from' : 'Paid for'} options={opt(others)} />
              <Select className="inp" value={r.candidateId} onChange={(x) => set(i, { candidateId: x })} aria-label={`Row ${i + 1} candidate`} placeholder="No candidate" options={candOpts} />
              <input className="inp" inputMode="decimal" placeholder="0.00" style={{ textAlign: 'right' }} aria-label={`Row ${i + 1} amount`} value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} />
              <input className="inp" placeholder="Narration (optional)" aria-label={`Row ${i + 1} narration`} value={r.narration} onChange={(e) => set(i, { narration: e.target.value })} />
              <CostCentreSelect className="inp" value={r.cc} onChange={(x) => set(i, { cc: x })} label={`Row ${i + 1} cost centre`} />
              {rows.length > 1 ? <Btn small kind="ghost" icon="trash" aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} /> : <span />}
              {err && <small className="bk-err">{err}</small>}
            </div>
          );
        })}
        <div className="toolbar" style={{ gap: 8 }}>
          <Btn small kind="s" icon="plus" onClick={() => setRows([...rows, blankV(rows[rows.length - 1])])}>Row</Btn>
          <Btn small kind="ghost" icon="plus" onClick={() => setRows([...rows, ...Array.from({ length: 5 }, () => blankV(rows[rows.length - 1]))])}>5 rows</Btn>
          <span className="mut" style={{ fontSize: 12.5 }}>New rows copy the date, type, cash/bank and cost centre of the row above.</span>
        </div>
        <div className="vf-foot">
          <span><b>{filled.length}</b> vouchers</span>
          <span>Total <b>{amt(total)}</b></span>
          {firstProblem && <span className="pill bd">Row {firstProblem.i + 1}: {problem(firstProblem.r)}</span>}
          <div style={{ flex: 1 }} />
          <Btn busy={busy} disabled={!filled.length || Boolean(firstProblem)} onClick={() => save(false)}>Save all as drafts</Btn>
          <Btn kind="p" icon="check" busy={busy} disabled={!filled.length || Boolean(firstProblem)} onClick={() => save(true)}>Post all</Btn>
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
