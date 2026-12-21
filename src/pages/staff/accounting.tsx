import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { HistoryCard, ItemHistoryModal, LockNotice, useControls } from '../../components/controls';
import { FileButton, FileDrop, FilePreview } from '../../components/files';
import { ShareButton } from '../../components/share';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Kpi, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, useToast, Paged, ShowMore, DateInput, usePagedQ, PageOf } from '../../components/ui';
import { DocFoot, DocHead } from '../../components/docPrint';
import { del, download, get, patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { CostCentreSelect, CostCentreShares, blankShare, shareRow, sharesForApi, sharesProblem, type CcShareRow } from './costcentres';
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
  subtype: string | null;
  organisationId: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  tin: string | null;
  systemKey?: string | null;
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
/** Voucher type colour → pill class. */
const PILL: Record<string, string> = { g: 'ok', r: 'bd', c: 'in', v: 'in', a: 'wa', p: 'mu' };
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
      <DateInput className="inp" value={from} onChange={(e) => onChange(e.target.value, to)} aria-label="From" />
      <span className="mut">to</span>
      <DateInput className="inp" value={to} onChange={(e) => onChange(from, e.target.value)} aria-label="To" />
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
  const q = useQ<{ entries: Array<{ id: string; entryNo: string; date: string; type: string; typeName: string; narration: string; party: string | null; total: string; lines: Array<{ code: string; ledger: string; debit: string; credit: string; memo: string | null; candidate: string | null; costCentre: string | null }> }>; totals: { debit: string; credit: string; vouchers: number }; company?: { name: string; address: string | null }; byType: Array<{ type: string; typeName: string; count: number }> }>(['day-book'], '/accounting/day-book', { from, to, type });
  const ref = useEnter(q.data);
  const nav = useNavigate();
  const [open, setOpen] = useState<Set<string>>(new Set());
  // PDF: render every voucher (no "Show more"), then open the print dialog, where "Save as PDF" is offered.
  const [printing, setPrinting] = useState(false);
  const printPdf = () => {
    setPrinting(true);
    setTimeout(() => (window.print(), setPrinting(false)), 80);
  };
  const toggle = (id: string) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const all = q.data?.entries ?? [];
  const allOpen = all.length > 0 && all.every((e) => open.has(e.id));
  // Money in / out: what each voucher puts into or takes out of a cash or bank ledger.
  const cb = useQ<Ledger[]>(['cash-bank'], '/accounting/cash-bank');
  const cashCodes = new Set((cb.data ?? []).map((l) => l.code));
  const flow = (e: (typeof all)[number]) => {
    let inc = 0;
    let out = 0;
    for (const l of e.lines) if (cashCodes.has(l.code)) (inc += Number(l.debit)), (out += Number(l.credit));
    return { inc, out };
  };
  const flows = new Map(all.map((e) => [e.id, flow(e)]));
  const totIn = [...flows.values()].reduce((a, f) => a + f.inc, 0);
  const totOut = [...flows.values()].reduce((a, f) => a + f.out, 0);
  return (
    <div ref={ref} className="doc-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="noprint">
        <PageHead title="Day book" sub="Every posted voucher for the period. Click a voucher to see its lines.">
          <Link className="btn p" to="/staff/accounting/vouchers"><Icon n="doc" size="sm" /> View vouchers</Link>
          <ExportButtons path="/accounting/day-book" name={`day-book-${from}-${to}`} query={{ from, to, type: type || undefined }} />
          <Btn small kind="p" icon="print" onClick={printPdf}>PDF</Btn>
        </PageHead>
      </div>
      <DocHead title="Day book" lines={[`Period: ${date(from)} to ${date(to)}`, type ? `Voucher type: ${VTYPES[type]?.name}` : null]} />
      <div className="toolbar noprint" data-a>
        <DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} />
        <Select className="inp" value={type} onChange={setType} aria-label="Voucher type" placeholder="All voucher types" options={Object.entries(VTYPES).map(([k, v]) => ({ value: k, label: v.name }))} />
      </div>
      <Loading q={q}>
        {() => (
          <>
            <div className="kpis">
              <Kpi icon="doc" tone="p" value={q.data!.totals.vouchers} label="Vouchers" />
              <Kpi icon="right" tone="g" value={money(q.data!.totals.debit)} label="Total debit" />
              <Kpi icon="left" tone="c" value={money(q.data!.totals.credit)} label="Total credit" />
              <Kpi plain icon="download" tone="g" value={money(totIn)} label="Money in (cash and bank)" />
              <Kpi plain icon="upload" tone="r" value={money(totOut)} label="Money out (cash and bank)" />
            </div>
            <Card
              flat
              title={`${all.length} voucher${all.length === 1 ? '' : 's'}`}
              actions={all.length > 0 && !printing && (
                <Btn small icon={allOpen ? 'chev' : 'right'} onClick={() => setOpen(allOpen ? new Set() : new Set(all.map((e) => e.id)))}>
                  {allOpen ? 'Collapse all' : 'Expand all'}
                </Btn>
              )}
            >
              {all.length === 0 ? (
                <Empty icon="book" title="No vouchers in this period" />
              ) : (
                <ShowMore items={all} step={printing ? Math.max(all.length, 1) : 100}>
                  {(rows) => (
                    <div className="tw fit">
                      <table className="dbk">
                        <thead>
                          <tr><th style={{ width: 24 }} /><th>Voucher</th><th>Type</th><th>Particulars</th><th className="num">In</th><th className="num">Out</th><th className="num">Amount</th></tr>
                        </thead>
                        <tbody>
                          {rows.map((e) => {
                            const isOpen = open.has(e.id);
                            const vt = VTYPES[e.type];
                            return (
                              <Fragment key={e.id}>
                                <tr
                                  className={`vrow ${isOpen ? 'open' : ''}`}
                                  onClick={() => toggle(e.id)}
                                  tabIndex={0}
                                  aria-expanded={isOpen}
                                  onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), toggle(e.id))}
                                >
                                  <td><span className="caret"><Icon n="right" size="sm" /></span></td>
                                  <td style={{ whiteSpace: 'nowrap' }}><b>{e.entryNo}</b><div className="mut" style={{ fontSize: 12 }}>{date(e.date)}</div></td>
                                  <td><span className={`pill ${PILL[vt?.tone ?? 'p']}`}>{e.typeName}</span></td>
                                  <td style={{ width: '100%', maxWidth: 0, minWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.narration}>
                                    {e.party ? <b>{e.party}</b> : null}{e.party && e.narration ? ' · ' : ''}<span className="mut">{e.narration}</span>
                                  </td>
                                  <td className="num dbk-in">{flows.get(e.id)!.inc > 0 ? amt(flows.get(e.id)!.inc) : <span className="mut">–</span>}</td>
                                  <td className="num dbk-out">{flows.get(e.id)!.out > 0 ? amt(flows.get(e.id)!.out) : <span className="mut">–</span>}</td>
                                  <td className="num" style={{ fontWeight: 700 }}>{amt(e.total)}</td>
                                </tr>
                                {isOpen && (
                                  <>
                                    {e.lines.map((l, i) => (
                                      <tr key={`${e.id}${i}`} className="ln">
                                        <td />
                                        <td className="mut">{l.code}</td>
                                        <td colSpan={4} style={{ paddingLeft: Number(l.credit) > 0 ? 30 : 10 }}>
                                          {Number(l.credit) > 0 ? 'To ' : ''}{l.ledger}
                                          {l.candidate ? <span className="mut"> · {l.candidate}</span> : null}
                                          {l.memo ? <span className="mut"> · {l.memo}</span> : null}
                                          {l.costCentre ? <span className="pill mu" style={{ marginLeft: 6 }}>{l.costCentre}</span> : null}
                                        </td>
                                        <td className="num">{Number(l.debit) > 0 ? `${amt(l.debit)} Dr` : `${amt(l.credit)} Cr`}</td>
                                      </tr>
                                    ))}
                                    <tr className="ln">
                                      <td />
                                      <td colSpan={6} style={{ textAlign: 'right' }}>
                                        <Btn small icon="eye" onClick={() => nav(`/staff/accounting/vouchers/${e.id}`)}>Open voucher</Btn>
                                      </td>
                                    </tr>
                                  </>
                                )}
                              </Fragment>
                            );
                          })}
                          <tr className="tot"><td colSpan={4}>Total (debit = credit)</td><td className="num dbk-in">{amt(totIn)}</td><td className="num dbk-out">{amt(totOut)}</td><td className="num">{amt(q.data!.totals.debit)}</td></tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </ShowMore>
              )}
            </Card>
            <DocFoot />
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
  const { q: list, pager } = usePagedQ<{ id: string; entryNo: string; date: string; type: string; typeName: string; narration: string; party: string | null; status: string; amount: string; reversed: boolean; sourceType: string | null }>(['vouchers'], '/accounting/vouchers', { status: status || undefined, q: dq || undefined, group: group || undefined }, 50);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(group);
  const rows = list.data?.items ?? [];
  // One button per kind of voucher; receipts and payments become cash or bank from the ledger chosen in the form.
  const NEW: Array<[string, string, string, string]> = [
    ['receipt', 'Receipt', 'g', 'plus'],
    ['payment', 'Payment', 's', 'plus'],
    ['contra', 'Contra', 'w', 'swap'],
    ['journal', 'Journal', 's', 'plus'],
  ];
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title={group ? `${label(group)} vouchers` : 'Vouchers'} sub="Receipts and payments go through the cash or bank ledger you choose. Journals never touch cash or bank; contra moves money between cash and bank only.">
        {can('accounting', 'create') &&
          NEW.filter(([t]) => !group || group === t).map(([t, name, kind, icon]) => (
            <Btn key={t} kind={kind as 'g'} icon={icon} onClick={() => nav(`/staff/accounting/vouchers/new?type=${t}`)}>
              {name}
            </Btn>
          ))}
        {can('accounting', 'create') && (!group || group === 'receipt' || group === 'payment' || group === 'journal') && (
          <Btn kind="s" icon="plus" onClick={() => nav(`/staff/accounting/vouchers/bulk${group ? `?kind=${group}` : ''}`)}>Multiple entry</Btn>
        )}
      </PageHead>
      <div className="toolbar" data-a>
        <Tabs value={group} onChange={(v) => setSp(v ? { group: v } : {})} items={[['', 'All'], ['receipt', 'Receipts'], ['payment', 'Payments'], ['contra', 'Contra'], ['journal', 'Journal']]} />
        <Select className="inp" value={status} onChange={(s) => setSp({ ...(group ? { group } : {}), ...(s ? { status: s } : {}) })} aria-label="Status" placeholder="Posted and draft" options={[{ value: 'posted', label: 'Posted' }, { value: 'draft', label: 'Draft' }]} />
        <SearchBox value={q} onChange={setQ} placeholder="Number, narration, party" />
      </div>
      <Card flat>
        <Loading q={list}>
          {() =>
            rows.length === 0 ? (
              <Empty icon="book" title="No vouchers" />
            ) : (
              <>
                {
                  <div className="tw fit">
                    <table>
                      <thead>
                        <tr><th>Voucher</th><th>Type</th><th>Narration</th><th>Status</th><th className="r">Amount</th></tr>
                      </thead>
                      <tbody>
                        {rows.map((v) => (
                          <tr key={v.id} className="cl" onClick={() => nav(`/staff/accounting/vouchers/${v.id}`)}>
                            <td style={{ whiteSpace: 'nowrap' }}><b>{v.entryNo}</b><div className="mut" style={{ fontSize: 12 }}>{date(v.date)}</div></td>
                            <td>{v.typeName}</td>
                            <td>{v.narration}{v.party ? <span className="mut"> · {v.party}</span> : null}</td>
                            <td><Pill s={v.status} /> {v.reversed && <span className="pill bd">Reversed</span>} {v.sourceType && !['voucher', 'opening'].includes(v.sourceType) && <span className="pill mu">Auto</span>}</td>
                            <td className="r">{amt(v.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                }
                {pager}
              </>
            )
          }
        </Loading>
      </Card>
    </div>
  );
}

/** shares: several cost centres with an amount or % of the line, for information only (the debit or credit stays as typed). */
type Line = { accountId: string; debit: string; credit: string; memo: string; cc: string; shares: CcShareRow[] };
/** A ledger on the cash/bank side of a receipt or payment for what the cash or bank amount does not cover (discount, charges…). */
type Adj = { accountId: string; amount: string };
const blankLine = (): Line => ({ accountId: '', debit: '', credit: '', memo: '', cc: '', shares: [] });
/** A voucher line as the API takes it. */
type BuiltLine = { accountId: string; debit: string; credit: string; memo: string | null; costCentreId: string | null; costCentres?: Array<{ costCentreId: string; amount?: string; percent?: string }> };
/** The line's breakdown for the API, or nothing when it has none. */
const sharesOf = (rows: CcShareRow[]) => {
  const out = sharesForApi(rows);
  return out.length ? { costCentres: out } : {};
};
const toC = (s: string) => Math.round((Number(s) || 0) * 100);
const fromC = (c: number) => (c / 100).toFixed(2);

export function VoucherNew() {
  const [sp] = useSearchParams();
  const alterId = sp.get('alter');
  const [type, setType] = useState(sp.get('type') ?? 'journal');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const [d, setD] = useState({ date: today(), narration: '', reference: '', party: '' });
  const [cbId, setCbId] = useState('');
  // Receipt / payment: one party ledger, the cash or bank ledger under it, then ledgers for anything the cash or bank amount does not cover.
  const [party, setParty] = useState({ accountId: '', amount: '' });
  // Receipt / payment: one or more cost centres, each with an optional amount or % of the party amount (information only).
  const [ccRows, setCcRows] = useState<CcShareRow[]>([blankShare()]);
  const cc = ccRows.find((r) => r.cc)?.cc ?? '';
  // Journal line whose cost centre breakdown is open.
  const [splitAt, setSplitAt] = useState<number | null>(null);
  const [cbAmt, setCbAmt] = useState<string | null>(null); // null: same as the party amount
  const [adj, setAdj] = useState<Adj[]>([]);
  const [contra, setContra] = useState({ from: '', to: '', amount: '', cc: '' });
  const [lines, setLines] = useState<Line[]>([blankLine(), blankLine()]);
  const [candidateId, setCandidateId] = useState('');
  const [billId, setBillId] = useState('');
  const [viewBill, setViewBill] = useState(false);
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  // Receipt and payment are one form each: the cash or bank ledger chosen decides whether the voucher is
  // saved as a cash or a bank receipt/payment (the API keeps them as separate voucher types).
  const ui = type.endsWith('receipt') ? 'receipt' : type.endsWith('payment') ? 'payment' : type;
  const simple = (ui === 'receipt' || ui === 'payment') && !alterId;
  const recv = ui === 'receipt';
  const all = (ledgers.data ?? []).filter((l) => l.isActive);
  const other = all.filter((l) => !l.cashBank && !(type === 'journal' && l.isControl));
  const cashBankAll = all.filter((l) => l.cashBank);
  const kind = cashBankAll.find((l) => l.id === cbId)?.cashBank?.kind;
  const entryType = simple ? `${kind ?? (type.startsWith('bank') ? 'bank' : 'cash')}_${ui}` : type;
  // Candidate: receipts, payments and journals. Bill copy: receipts and payments only.
  const withCandidate = ui !== 'contra';
  const withBill = ui === 'receipt' || ui === 'payment';
  // From the Cash or Bank page (type=cash_receipt etc.): preselect the book when there is only one of that kind.
  useEffect(() => {
    if (cbId || !simple || !/^(cash|bank)_/.test(type)) return;
    const want = type.split('_')[0];
    const books = cashBankAll.filter((l) => l.cashBank?.kind === want);
    if (books.length === 1) setCbId(books[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledgers.data, type]);

  useEffect(() => {
    if (!alterId) return;
    get(`/accounting/vouchers/${alterId}`).then((v) => {
      setType(v.entryType);
      setD({ date: today(), narration: v.narration, reference: v.reference ?? '', party: v.party ?? '' });
      setLines(v.lines.map((l: any) => ({ accountId: l.accountId, debit: Number(l.debit) ? l.debit : '', credit: Number(l.credit) ? l.credit : '', memo: l.memo ?? '', cc: l.costCentreId ?? '', shares: (l.costCentres ?? []).map((c: any) => shareRow(c.costCentreId, c.amount, c.percent)) })));
      setCandidateId(v.lines.find((l: any) => l.candidateId)?.candidateId ?? '');
      setBillId(v.attachmentFileId ?? '');
    });
  }, [alterId]);

  const partyC = toC(party.amount);
  const cbC = cbAmt === null ? partyC : toC(cbAmt);
  const restC = partyC - cbC - adj.reduce((a, r) => a + toC(r.amount), 0);
  // What the cash or bank amount does not cover goes on a new ledger row, filled with the rest; it repeats until balanced.
  const adjRows: Array<Adj & { auto?: boolean }> = simple && restC > 0 ? [...adj, { accountId: '', amount: fromC(restC), auto: true }] : adj;
  const built = useMemo<BuiltLine[]>(() => {
    if (simple) {
      const book = (c: number) => (recv ? { debit: fromC(c), credit: '0' } : { debit: '0', credit: fromC(c) });
      const against = (c: number) => (recv ? { debit: '0', credit: fromC(c) } : { debit: fromC(c), credit: '0' });
      return [
        { accountId: party.accountId, ...against(partyC), memo: null, costCentreId: cc || null, ...sharesOf(ccRows) },
        { accountId: cbId, ...book(cbC), memo: null, costCentreId: null },
        ...adjRows.filter((r) => toC(r.amount) > 0).map((r) => ({ accountId: r.accountId, ...book(toC(r.amount)), memo: null, costCentreId: cc || null })),
      ];
    }
    if (type === 'contra' && !alterId) return [{ accountId: contra.to, debit: contra.amount, credit: '0', memo: null, costCentreId: contra.cc || null }, { accountId: contra.from, debit: '0', credit: contra.amount, memo: null, costCentreId: contra.cc || null }];
    return lines.filter((l) => l.accountId).map((l) => ({ accountId: l.accountId, debit: l.debit || '0', credit: l.credit || '0', memo: l.memo.trim() || null, costCentreId: (l.shares.find((r) => r.cc)?.cc ?? l.cc) || null, ...sharesOf(l.shares) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simple, recv, type, party, ccRows, cbId, cbAmt, adj, contra, lines, alterId]);
  const ccProblem = simple ? sharesProblem(ccRows, true) : lines.map((l) => sharesProblem(l.shares, true)).find(Boolean) ?? null;
  const dr = built.reduce((a, l) => a + Number(l.debit || 0), 0);
  const cr = built.reduce((a, l) => a + Number(l.credit || 0), 0);
  const missingAccount =
    built.some((l) => !l.accountId) ||
    (simple
      ? !cbId || !party.accountId || adjRows.some((r) => toC(r.amount) > 0 && !r.accountId)
      : type === 'contra' && !alterId
        ? !contra.from || !contra.to
        : lines.some((l) => (Number(l.debit) > 0 || Number(l.credit) > 0) && !l.accountId));
  const canSave = built.length >= 2 && !missingAccount && dr > 0 && Math.abs(dr - cr) <= 0.001 && (!simple || cbC > 0) && !ccProblem;

  async function save(postIt: boolean) {
    if (!canSave) return;
    setBusy(true);
    try {
      const tag = withCandidate && candidateId ? candidateId : null;
      const body = { type: entryType, ...d, reference: d.reference || null, party: d.party || null, lines: built.map((l) => ({ ...l, candidateId: tag })), attachmentFileId: withBill && billId ? billId : null, post: postIt };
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
      <PageHead
        title={alterId ? 'Alter voucher' : simple ? (recv ? 'New receipt' : 'New payment') : `New ${VTYPES[type]?.name ?? 'voucher'}`}
        sub={alterId ? 'The original is reversed and this corrected voucher is posted in its place.' : type === 'journal' ? 'Adjustments between non-cash ledgers. Cash and bank are not allowed here.' : type === 'contra' ? 'Move money between cash and bank, or between two banks.' : `Money ${recv ? 'received into' : 'paid from'} a cash or bank ledger.`}
      />
      {!alterId && (
        <div className="toolbar" style={{ gap: 10 }}>
          <Tabs value={ui} onChange={setType} items={[['receipt', 'Receipt'], ['payment', 'Payment'], ['contra', 'Contra'], ['journal', 'Journal']]} />
          {(ui === 'receipt' || ui === 'payment') && (
            <Btn kind="s" icon="plus" onClick={() => nav(`/staff/accounting/vouchers/bulk?kind=${ui}${kind ? `&book=${kind}` : /^(cash|bank)_/.test(type) ? `&book=${type.split('_')[0]}` : ''}`)}>
              Multiple {ui === 'receipt' ? 'receipts' : 'payments'}
            </Btn>
          )}
        </div>
      )}
      {/* One compact card: header fields in a row, the lines, narration, then totals and post. */}
      <div className="card vf">
        <div className={`vf-head ${simple ? 'vf-4' : ''}`}>
          <Field label="Date"><DateInput value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></Field>
          <Field label="Reference (optional)"><input value={d.reference} placeholder="Cheque, receipt or bill no." onChange={(e) => setD({ ...d, reference: e.target.value })} /></Field>
          {withCandidate && (
            <div className="wide">
              <Field label="Candidate (optional)">
                <Select value={candidateId} onChange={setCandidateId} options={(cands.data?.items ?? []).map((c) => ({ value: c.id, label: c.fullName, hint: c.refNo }))} placeholder="Not for a candidate" />
              </Field>
            </div>
          )}
          {simple && (
            <div className="wide">
              <Field label="Cost centres (optional)" hint="Amount or % of the amount. Shown on the voucher for information; debits and credits do not change.">
                <CostCentreShares rows={ccRows} onChange={setCcRows} baseCents={partyC} needValues />
              </Field>
            </div>
          )}
        </div>
        {type === 'contra' && !alterId && (
          <div className="vf-head vf-contra">
            <Field label="From"><Select value={contra.from} onChange={(x) => setContra({ ...contra, from: x })} options={opts(cashBankAll)} placeholder="Cash or bank" /></Field>
            <Field label="To"><Select value={contra.to} onChange={(x) => setContra({ ...contra, to: x })} options={opts(cashBankAll.filter((l) => l.id !== contra.from))} placeholder="Cash or bank" /></Field>
            <Field label="Amount"><input inputMode="decimal" style={{ textAlign: 'right' }} value={contra.amount} onChange={(e) => setContra({ ...contra, amount: e.target.value })} /></Field>
            <Field label="Cost centre"><CostCentreSelect value={contra.cc} onChange={(x) => setContra({ ...contra, cc: x })} /></Field>
          </div>
        )}
        {simple && (
          <div className="vf-lines vf-rp">
            <div className="vf-line vf-lh"><span>{recv ? 'Received from (credit)' : 'Paid for (debit)'}</span><span className="r">Amount</span><span /></div>
            <div className="vf-line">
              <Select className="inp" value={party.accountId} onChange={(v) => setParty({ ...party, accountId: v })} aria-label="Ledger" placeholder="Ledger" options={opts(other)} />
              <input className="inp" inputMode="decimal" placeholder="0.00" aria-label="Amount" style={{ textAlign: 'right' }} value={party.amount} onChange={(e) => setParty({ ...party, amount: e.target.value })} />
              <span />
            </div>
            <div className="vf-line vf-lh">
              <span>{recv ? 'Into (cash or bank)' : 'From (cash or bank)'}{kind && <em className="vf-kind"> · saved as a {kind} {ui}</em>}</span>
              <span className="r">Amount</span>
              <span />
            </div>
            <div className="vf-line">
              <Select className="inp" value={cbId} onChange={setCbId} aria-label="Cash or bank ledger" placeholder="Choose cash or bank ledger" options={opts(cashBankAll)} />
              <input className="inp" inputMode="decimal" placeholder="0.00" aria-label="Cash or bank amount" style={{ textAlign: 'right' }} value={cbAmt ?? (partyC ? fromC(partyC) : '')} onChange={(e) => setCbAmt(e.target.value)} />
              <span />
            </div>
            {adjRows.map((r, i) => (
              <div key={i} className="vf-line">
                <Select
                  className="inp"
                  value={r.accountId}
                  onChange={(v) => setAdj(r.auto ? [...adj, { accountId: v, amount: r.amount }] : adj.map((x, j) => (j === i ? { ...x, accountId: v } : x)))}
                  aria-label="Ledger for the rest"
                  placeholder={recv ? 'Ledger for the rest (e.g. discount allowed)' : 'Ledger for the rest (e.g. discount received)'}
                  options={opts(other)}
                />
                <input className="inp" inputMode="decimal" placeholder="0.00" aria-label="Amount for the rest" style={{ textAlign: 'right' }} value={r.amount} onChange={(e) => setAdj(r.auto ? [...adj, { accountId: '', amount: e.target.value }] : adj.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                {r.auto ? <span /> : <Btn small kind="ghost" icon="trash" aria-label="Remove line" onClick={() => setAdj(adj.filter((_, j) => j !== i))} />}
              </div>
            ))}
          </div>
        )}
        {(!simple && !(type === 'contra' && !alterId)) && (
          <div className="vf-lines">
            <div className="vf-line vf-jl vf-lh"><span>Ledger</span><span>Cost centre</span><span className="r">Debit</span><span className="r">Credit</span><span /></div>
            {lines.map((l, i) => (
              <div key={i} className="vf-line vf-jl">
                <Select className="inp" value={l.accountId} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, accountId: v } : x)))} aria-label="Ledger" placeholder="Ledger" options={opts(type === 'journal' ? other : all)} />
                <div className="vf-cc">
                  {l.shares.some((r) => r.cc) ? (
                    <Btn small kind="s" className="vf-ccn" onClick={() => setSplitAt(i)} title="Cost centres and amounts">
                      {l.shares.filter((r) => r.cc).length} cost centre{l.shares.filter((r) => r.cc).length === 1 ? '' : 's'}
                    </Btn>
                  ) : (
                    <CostCentreSelect className="inp" value={l.cc} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, cc: v } : x)))} />
                  )}
                  <Btn small kind="ghost" aria-label={`Line ${i + 1}: several cost centres with amounts or %`} title="Several cost centres with amounts or %" onClick={() => setSplitAt(i)}>%</Btn>
                </div>
                <input className="inp" style={{ textAlign: 'right' }} inputMode="decimal" placeholder="0.00" aria-label="Debit" value={l.debit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, debit: e.target.value, credit: e.target.value ? '' : x.credit } : x)))} />
                <input className="inp" style={{ textAlign: 'right' }} inputMode="decimal" placeholder="0.00" aria-label="Credit" value={l.credit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, credit: e.target.value, debit: e.target.value ? '' : x.debit } : x)))} />
                {lines.length > 2 ? <Btn small kind="ghost" icon="trash" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))} /> : <span />}
              </div>
            ))}
            <Btn small kind="s" icon="plus" onClick={() => setLines([...lines, blankLine()])}>Line</Btn>
          </div>
        )}
        {splitAt !== null && lines[splitAt] && (
          <Modal
            title={`Cost centres for line ${splitAt + 1}`}
            onClose={() => setSplitAt(null)}
            footer={<Btn kind="p" disabled={Boolean(sharesProblem(lines[splitAt].shares, true))} onClick={() => setSplitAt(null)}>Done</Btn>}
          >
            <p className="mut" style={{ marginTop: 0, fontSize: 13 }}>Give each cost centre an amount or a % of this line. They are shown on the voucher for information; the debit or credit stays as typed.</p>
            <CostCentreShares
              rows={lines[splitAt].shares.length ? lines[splitAt].shares : [{ ...blankShare(), cc: lines[splitAt].cc }]}
              onChange={(rows) => setLines(lines.map((x, j) => (j === splitAt ? { ...x, shares: rows, cc: rows.find((r) => r.cc)?.cc ?? '' } : x)))}
              baseCents={toC(lines[splitAt].debit || lines[splitAt].credit)}
              needValues
            />
          </Modal>
        )}
        <div className={withBill ? 'vf-tail' : undefined}>
          <Field label="Narration (optional)">
            {withBill ? (
              <textarea value={d.narration} placeholder="What this voucher is for" onChange={(e) => setD({ ...d, narration: e.target.value })} />
            ) : (
              <input value={d.narration} placeholder="What this voucher is for" onChange={(e) => setD({ ...d, narration: e.target.value })} />
            )}
          </Field>
          {withBill && (
            <div className="vf-bill">
              <span className="vf-bl">Bill copy (optional)</span>
              {billId ? (
                <div className="vf-bill-on">
                  <Icon n="file" size="sm" />
                  <b>Bill copy attached</b>
                  <Btn small kind="s" icon="eye" onClick={() => setViewBill(true)}>View</Btn>
                  <Btn small kind="ghost" icon="trash" aria-label="Remove bill copy" onClick={() => setBillId('')} />
                </div>
              ) : (
                <FileDrop paste kind="receipt" accept="image/*,application/pdf" label="Attach bill copy" hint="Photo or PDF. You can also paste a screenshot." onUploaded={(id) => setBillId(id)} />
              )}
            </div>
          )}
        </div>
        {viewBill && billId && (
          <Modal wide title="Bill copy" onClose={() => setViewBill(false)} footer={<FileButton id={billId}>Open full size</FileButton>}>
            <div className="docview"><FilePreview id={billId} alt="Bill copy" /></div>
          </Modal>
        )}
        <div className="vf-foot">
          <span>Debit <b>{amt(dr)}</b></span>
          <span>Credit <b>{amt(cr)}</b></span>
          {Math.abs(dr - cr) > 0.001 ? <span className="pill bd">Difference {amt(dr - cr)}</span> : dr > 0 ? <span className="pill ok">Balanced</span> : null}
          {missingAccount && dr > 0 && <span className="pill bd">Choose an account for every voucher line</span>}
          {ccProblem && <span className="pill bd">{ccProblem}</span>}
          {simple && partyC > 0 && cbC <= 0 && <span className="pill bd">Enter the {recv ? 'amount received into' : 'amount paid from'} cash or bank</span>}
          <div style={{ flex: 1 }} />
          {!alterId && <Btn busy={busy} disabled={!canSave} onClick={() => save(false)}>Save draft</Btn>}
          <Btn kind="p" icon="check" busy={busy} disabled={!canSave} onClick={() => save(true)}>
            {alterId ? 'Reverse and post' : 'Post'}
          </Btn>
        </div>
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
  const [bill, setBill] = useState(false);
  const ref = useEnter(q.data?.status);
  const postM = useM(() => post(`/accounting/vouchers/${id}/post`), { ok: 'Posted', onDone: () => q.refetch() });
  const delM = useM(() => del(`/accounting/vouchers/${id}`), { ok: 'Draft deleted', onDone: () => nav('/staff/accounting/vouchers') });
  const revM = useM((reason: string) => post<{ id: string; entryNo: string }>(`/accounting/vouchers/${id}/reverse`, { reason }), { ok: (r) => `Reversed by ${r.entryNo}`, onDone: (r) => (setRev(false), nav(`/staff/accounting/vouchers/${r.id}`)) });
  const ctl = useControls('voucher', id);
  const locked = Boolean(ctl.data?.lock.locked);
  return (
    <Loading q={q}>
      {() => {
        const v = q.data;
        const manual = !v.sourceType || ['voucher', 'opening'].includes(v.sourceType);
        const dr = v.lines.reduce((a: number, l: any) => a + Number(l.debit), 0);
        const shareText = [
          `${VTYPES[v.entryType]?.name ?? 'Voucher'} ${v.entryNo}`,
          `Date: ${date(v.entryDate)}`,
          v.party ? `Party: ${v.party}` : null,
          v.reference ? `Reference: ${v.reference}` : null,
          v.narration ? `Narration: ${v.narration}` : null,
          '',
          ...v.lines.map((l: any) => `${l.accountName}: ${Number(l.debit) ? `${amt(l.debit)} Dr` : `${amt(l.credit)} Cr`}${(l.costCentres ?? []).length ? ` (${l.costCentres.map((c: any) => `${c.costCentre} ${amt(c.amount)}`).join(', ')})` : ''}`),
          '',
          `Total: ${amt(dr)}`,
        ].filter((x) => x !== null).join('\n');
        return (
          <div ref={ref} className="doc-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a><Link to="/staff/accounting/vouchers">Vouchers</Link> / {v.entryNo}</div>
            <DocHead
              title={`${VTYPES[v.entryType]?.name ?? 'Journal'} voucher`}
              lines={[`No. ${v.entryNo}`, `Date: ${date(v.entryDate)}`, v.status !== 'posted' ? `Status: ${label(v.status)}` : null]}
              party={(v.party || v.reference || v.narration) && (
                <>
                  {v.party && <div><span className="mut">Party:</span> <b>{v.party}</b></div>}
                  {v.reference && <div><span className="mut">Reference:</span> {v.reference}</div>}
                  {v.narration && <div><span className="mut">Narration:</span> {v.narration}</div>}
                </>
              )}
            />
            <div className="noprint">
            <PageHead title={`${v.entryNo} · ${VTYPES[v.entryType]?.name}`} sub={`${date(v.entryDate)}${v.narration ? ` · ${v.narration}` : ''}${v.party ? ` · ${v.party}` : ''}`}>
              <Pill s={v.status} />
              {v.status === 'draft' && can('accounting', 'approve') && <Btn kind="g" icon="check" busy={postM.isPending} disabled={locked} onClick={() => postM.mutate(undefined)}>Post</Btn>}
              {v.status === 'draft' && can('accounting', 'delete') && manual && <Btn kind="d" icon="trash" disabled={locked} onClick={() => delM.mutate(undefined)}>Delete draft</Btn>}
              {v.status === 'posted' && !v.reversedBy && v.entryType !== 'reversal' && manual && can('accounting', 'approve') && (
                <>
                  <Btn icon="edit" disabled={locked} onClick={() => nav(`/staff/accounting/vouchers/new?alter=${v.id}`)}>Alter</Btn>
                  <Btn kind="d" icon="refresh" disabled={locked} onClick={() => setRev(true)}>Reverse</Btn>
                </>
              )}
              {v.attachmentFileId && <Btn icon="file" onClick={() => setBill(true)}>Bill copy</Btn>}
              <ShareButton small={false} title={`${VTYPES[v.entryType]?.name ?? 'Voucher'} ${v.entryNo}`} text={shareText} />
              <Btn icon="print" onClick={() => window.print()}>Print</Btn>
            </PageHead>
            </div>
            {manual && <div className="noprint"><LockNotice type="voucher" id={v.id} c={ctl.data} /></div>}
            {(v.reversedBy || v.reversalOfId || v.amendedFromId || v.amendedBy) && (
              <div className="card noprint" data-a style={{ background: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}>
                {v.reversedBy && <div>Reversed by <Link to={`/staff/accounting/vouchers/${v.reversedBy.id}`}>{v.reversedBy.entryNo}</Link></div>}
                {v.reversalOfId && <div>This reverses <Link to={`/staff/accounting/vouchers/${v.reversalOfId}`}>{v.reference}</Link></div>}
                {v.amendedFromId && <div>Corrected version of <Link to={`/staff/accounting/vouchers/${v.amendedFromId}`}>the original voucher</Link></div>}
                {v.amendedBy && <div>Replaced by <Link to={`/staff/accounting/vouchers/${v.amendedBy.id}`}>{v.amendedBy.entryNo}</Link></div>}
              </div>
            )}
            {!manual && <p className="mut noprint" data-a>Posted automatically from {label(v.sourceType)}. Change it from the {label(v.sourceType)} itself.</p>}
            <Card flat>
              <div className="tw fit">
                <table>
                  <thead><tr><th>#</th><th>Ledger</th><th>Candidate</th><th>Narration</th><th>Cost centre</th><th className="r">Debit</th><th className="r">Credit</th></tr></thead>
                  <tbody>
                    {v.lines.map((l: any) => (
                      <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.accountId}`)}>
                        <td>{l.lineNo}</td>
                        <td>{l.accountCode} · {l.accountName}</td>
                        <td onClick={(e) => e.stopPropagation()}>{l.candidate ? <Link to={`/staff/candidates/${l.candidate.id}`}>{l.candidate.fullName}</Link> : ''}{l.candidate && <div className="mut" style={{ fontSize: 12 }}>{l.candidate.refNo}</div>}</td>
                        <td className="mut">{l.memo ?? ''}{l.originalCurrency ? ` (${money(l.originalAmount, l.originalCurrency)} @ ${l.fxRate})` : ''}</td>
                        <td>
                          {(l.costCentres ?? []).length ? (
                            (l.costCentres as Array<{ costCentreId: string; costCentre: string; amount: string; percent: string | null }>).map((c) => (
                              <div key={c.costCentreId} style={{ whiteSpace: 'nowrap' }}>
                                {c.costCentre} <span className="mut">{amt(c.amount)}{c.percent ? ` (${Number(c.percent)}%)` : ''}</span>
                              </div>
                            ))
                          ) : (l.costCentre ?? '')}
                        </td>
                        <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td>
                        <td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                      </tr>
                    ))}
                    <tr className="tot"><td colSpan={5}>Total</td><td className="r">{amt(dr)}</td><td className="r">{amt(dr)}</td></tr>
                  </tbody>
                </table>
              </div>
            </Card>
            <DocFoot signatures={['Prepared by', 'Checked by', 'Approved by', ...(v.entryType.endsWith('_payment') ? ['Received by'] : [])]} />
            <div className="noprint"><HistoryCard c={ctl.data} /></div>
            {bill && v.attachmentFileId && (
              <Modal wide title={`Bill copy · ${v.entryNo}`} onClose={() => setBill(false)} footer={<FileButton id={v.attachmentFileId}>Open full size</FileButton>}>
                <div className="docview"><FilePreview id={v.attachmentFileId} alt={`Bill copy ${v.entryNo}`} /></div>
              </Modal>
            )}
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
  const [view, setView] = useState<Ledger | null>(null);
  const [gone, setGone] = useState<Ledger | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data);
  const types = ['asset', 'liability', 'equity', 'income', 'expense'];
  const needle = search.trim().toLowerCase();
  const shown = (q.data ?? []).filter(
    (l) =>
      (!type || l.type === type) &&
      (!needle || [l.name, l.code, l.groupName, l.subtype, l.contactName, l.phone, l.email].some((x) => x && x.toLowerCase().includes(needle))),
  );
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Ledgers" sub="The chart of accounts. Ledgers stay editable; posted vouchers keep their history.">
        <Link className="btn s" to="/staff/accounting/unders"><Icon n="tag" size="sm" /> Unders</Link>
        {can('accounting', 'create') && <Link className="btn s" to="/staff/accounting/ledgers/bulk"><Icon n="plus" size="sm" /> Multiple entry</Link>}
        {can('accounting', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New ledger</Btn>}
      </PageHead>
      <div className="toolbar" data-a>
        <SearchBox value={search} onChange={setSearch} placeholder="Search ledger name, code, under, contact…" />
        <Select className="inp" value={type} onChange={setType} aria-label="Ledger type" placeholder="All types" options={types.map((t) => ({ value: t, label: label(t) }))} />
        {q.data && <span className="mut" style={{ fontSize: 13 }}>{shown.length} of {q.data.length}</span>}
      </div>
      <Card flat>
        <Loading q={q}>
          {() =>
            shown.length === 0 ? (
              <Empty icon="search" title="No ledger matches" />
            ) : (
              <div className="tw fit">
                <table>
                  <thead><tr><th>Code</th><th>Ledger name</th><th>Under</th><th className="r">Opening</th><th className="r">Balance</th><th /></tr></thead>
                  <tbody>
                    {types.map((t) => {
                      const rows = shown.filter((l) => l.type === t);
                      if (rows.length === 0) return null;
                      return (
                        <Fragment key={t}>
                          <tr className="grp"><td colSpan={6}>{label(t)} · {rows.length}</td></tr>
                          {rows.map((l) => (
                            <tr key={l.id} className="cl" onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)} style={{ opacity: l.isActive ? 1 : 0.5 }}>
                              <td className="mut">{l.code}</td>
                              <td style={{ minWidth: 180 }}>
                                <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{l.name}</span>{' '}
                                {l.cashBank && <span className={`pill ${l.cashBank.kind === 'cash' ? 'ok' : 'in'}`}>{l.cashBank.kind}</span>} {l.isControl && <span className="pill mu">Control</span>}
                                {!l.isActive && <span className="pill mu">Inactive</span>}
                                {l.subtype && <div className="mut" style={{ fontSize: 12 }}>{l.subtype}</div>}
                              </td>
                              <td>{l.groupName}</td>
                              <td className="r">{amt(l.openingBalance)}</td>
                              <td className="r"><b>{amt(l.balance)}</b> {l.nature}</td>
                              <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                                <Btn small kind="ghost" icon="eye" onClick={() => setView(l)}>View</Btn>
                                {can('accounting', 'edit') && <Btn small kind="ghost" icon="edit" onClick={() => setEdit(l)}>Edit</Btn>}
                                {can('accounting', 'delete') && <Btn small kind="ghost" icon="trash" onClick={() => setGone(l)} aria-label={`Delete ${l.name}`}>Delete</Btn>}
                              </td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {view && <LedgerView l={view} onClose={() => setView(null)} onEdit={can('accounting', 'edit') ? () => (setView(null), setEdit(view)) : undefined} />}
      {edit && <LedgerModal l={edit === 'new' ? null : edit} existing={q.data ?? []} onClose={() => setEdit(null)} onDone={() => (setEdit(null), q.refetch())} />}
      {gone && <DeleteLedgerModal l={gone} onClose={() => setGone(null)} onDone={() => (setGone(null), q.refetch())} />}
    </div>
  );
}

/** Deletes a ledger that was never used. The server refuses ledgers with vouchers or ones the system posts to. */
function DeleteLedgerModal({ l, onClose, onDone }: { l: Ledger; onClose: () => void; onDone: () => void }) {
  const m = useM(() => del(`/accounting/ledgers/${l.id}`), { ok: `${l.name} deleted`, invalidate: [['ledgers'], ['unders']], onDone });
  return (
    <Modal title={`Delete ${l.name}?`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="d" icon="trash" busy={m.isPending} onClick={() => m.mutate(undefined)}>Delete ledger</Btn></>}>
      <p style={{ margin: 0 }}>
        <b>{l.code} · {l.name}</b> ({l.groupName}) will be removed from the chart of accounts. This cannot be undone.
      </p>
      <p className="mut" style={{ marginTop: 10 }}>
        Only a ledger that was never used can be deleted. If it has vouchers, an opening balance, or is used by invoices, bills or a client, turn it off instead (Edit › Active): its history stays in the books.
      </p>
    </Modal>
  );
}

/** Read-only details of one ledger. */
function LedgerView({ l, onClose, onEdit }: { l: Ledger; onClose: () => void; onEdit?: () => void }) {
  const nav = useNavigate();
  const row = (k: string, v: React.ReactNode) => (
    <>
      <span>{k}</span>
      <span>{v === null || v === undefined || v === '' ? '–' : v}</span>
    </>
  );
  return (
    <Modal
      title={l.name}
      onClose={onClose}
      footer={
        <>
          {onEdit && <Btn icon="edit" onClick={onEdit}>Edit</Btn>}
          <Btn kind="p" icon="book" onClick={() => nav(`/staff/accounting/ledgers/${l.id}`)}>Open statement</Btn>
        </>
      }
    >
      <div className="kv">
        {row('Ledger name', <b>{l.name}</b>)}
        {row('Code', l.code)}
        {row('Under', l.groupName)}
        {row('Type', label(l.type))}
        {row('Subtype', l.subtype)}
        {row('Currency', l.currency)}
        {row('Status', <Pill s={l.isActive ? 'active' : 'suspended'}>{l.isActive ? 'Active' : 'Inactive'}</Pill>)}
        {l.cashBank && row('Book', `${label(l.cashBank.kind)}${l.cashBank.bankName ? ` · ${l.cashBank.bankName}` : ''}${l.cashBank.last4 ? ` · ••${l.cashBank.last4}` : ''}`)}
        {row('Opening balance', amt(l.openingBalance))}
        {row('Total debit', amt(l.totalDebit))}
        {row('Total credit', amt(l.totalCredit))}
        {row('Balance', <b>{amt(l.balance)} {l.nature}</b>)}
        {row('Contact person', l.contactName)}
        {row('Email', l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : null)}
        {row('Phone', l.phone ? <a href={`tel:${l.phone}`}>{l.phone}</a> : null)}
        {row('WhatsApp', l.whatsapp)}
        {row('Address', l.address)}
        {row('TIN', l.tin)}
      </div>
    </Modal>
  );
}

const SUBTYPES = ['Indirect Expense', 'Direct Expense', 'Indirect Income', 'Direct Income', 'Bank', 'Cash', 'Sundry Debtors', 'Sundry Creditors', 'Duties and Taxes', 'Capital'];
const LEDGER_TYPES = ['asset', 'liability', 'equity', 'income', 'expense'];
const debitSide = (t: string) => t === 'asset' || t === 'expense';
const okAmount = (s: string) => s === '' || /^\d+(\.\d{1,2})?$/.test(s);
const toCents = (s: string) => Math.round(Number(s || 0) * 100);

/** Search box for "Under": pick an existing group or create a new one by typing its name. */
/** The unders that hold the cash and bank books. */
export const BOOK_UNDERS = ['Bank Accounts', 'Cash in Hand'];
export const bookKind = (under: string): 'bank' | 'cash' | null => (under.toLowerCase() === 'bank accounts' ? 'bank' : under.toLowerCase() === 'cash in hand' ? 'cash' : null);

function GroupPicker({ value, options, disabled, onPick }: { value: string; options: Array<{ name: string; type: string; parent?: string | null }>; disabled?: boolean; onPick: (g: { name: string; type: string | null }) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = options.filter((o) => o.name.toLowerCase().includes(needle));
  const canCreate = needle !== '' && !options.some((o) => o.name.toLowerCase() === needle);
  const pick = (g: { name: string; type: string | null }) => (onPick(g), setOpen(false));
  return (
    <div style={{ position: 'relative' }}>
      <input
        value={open ? q : value}
        placeholder="Search under… e.g. bank, sundry, rent"
        disabled={disabled}
        onFocus={() => (setQ(''), setOpen(true))}
        onChange={(e) => setQ(e.target.value)}
        onBlur={() => setOpen(false)}
        autoComplete="off"
      />
      {open && (
        <div className="dd" style={{ left: 0, right: 'auto', top: 48, width: '100%', maxHeight: 220, overflowY: 'auto', zIndex: 5 }}>
          {shown.map((o) => (
            <div key={`${o.type}|${o.name}`} className="it" onMouseDown={(e) => (e.preventDefault(), pick({ name: o.name, type: o.type }))}>
              <b style={{ fontSize: 13 }}>{o.name}</b> <span className="mut" style={{ fontSize: 12 }}>{o.parent ? `${o.parent} · ` : ''}{label(o.type)}</span>
            </div>
          ))}
          {canCreate && (
            <div className="it" onMouseDown={(e) => (e.preventDefault(), pick({ name: q.trim(), type: null }))}>
              <b style={{ fontSize: 13 }}>+ Create group “{q.trim()}”</b>
            </div>
          )}
          {shown.length === 0 && !canCreate && <div className="empty">Type to search or create a group</div>}
        </div>
      )}
    </div>
  );
}

function LedgerModal({ l, existing, onClose, onDone }: { l: Ledger | null; existing: Ledger[]; onClose: () => void; onDone: () => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const toast = useToast();
  const opening = (() => {
    const n = Number(l?.openingBalance ?? 0);
    const onDebit = debitSide(l?.type ?? '') ? n >= 0 : n < 0;
    const abs = Math.abs(n);
    return !abs ? { dr: '', cr: '' } : onDebit ? { dr: abs.toFixed(2), cr: '' } : { dr: '', cr: abs.toFixed(2) };
  })();
  const [v, setV] = useState({
    code: l?.code ?? '', name: l?.name ?? '', groupName: l?.groupName ?? '', type: l?.type ?? '', ...opening,
    subtype: l?.subtype ?? '', organisationId: l?.organisationId ?? '', contactName: l?.contactName ?? '', email: l?.email ?? '', phone: l?.phone ?? '', whatsapp: l?.whatsapp ?? '', address: l?.address ?? '', tin: l?.tin ?? '',
    bankName: l?.cashBank?.bankName ?? '', last4: l?.cashBank?.last4 ?? '', isActive: l?.isActive ?? true,
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const unders = useQ<Under[]>(['unders'], '/accounting/groups');
  const groups = new Map<string, { name: string; type: string; parent?: string | null }>();
  for (const g of unders.data ?? []) if (!l || g.type === l.type) groups.set(`${g.type}|${g.name.toLowerCase()}`, { name: g.name, type: g.type, parent: g.parent });
  for (const x of existing) if ((!l || x.type === l.type) && !groups.has(`${x.type}|${x.groupName.toLowerCase()}`)) groups.set(`${x.type}|${x.groupName.toLowerCase()}`, { name: x.groupName, type: x.type });
  if (!l || l.type === 'asset') for (const g of BOOK_UNDERS) if (!groups.has(`asset|${g.toLowerCase()}`)) groups.set(`asset|${g.toLowerCase()}`, { name: g, type: 'asset' });
  const options = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  const known = options.some((o) => o.name.toLowerCase() === v.groupName.toLowerCase());
  // "Bank Accounts" and "Cash in Hand" are the cash and bank books, so no separate selection is needed.
  const kind: '' | 'cash' | 'bank' = l?.cashBank?.kind ?? bookKind(v.groupName) ?? '';

  const net = debitSide(v.type) ? toCents(v.dr) - toCents(v.cr) : toCents(v.cr) - toCents(v.dr);
  const openingBalance = (net / 100).toFixed(2);
  const details = { subtype: v.subtype || null, organisationId: v.organisationId || null, contactName: v.contactName || null, email: v.email || null, phone: v.phone || null, whatsapp: v.whatsapp || null, address: v.address || null, tin: v.tin.trim() || null };
  const m = useM(
    () =>
      l
        ? patch(`/accounting/ledgers/${l.id}`, { code: v.code || undefined, name: v.name, groupName: v.groupName, openingBalance, isActive: v.isActive, ...details, ...(l.cashBank ? { bankName: v.bankName || null, last4: v.last4 || null } : {}) })
        : post('/accounting/ledgers', { name: v.name, type: v.type, groupName: v.groupName, openingBalance, ...details, cashBank: kind ? { kind, bankName: v.bankName || null, last4: v.last4 || null } : null }),
    { ok: 'Ledger saved', onDone },
  );

  /** Choosing a client fills the contact details from the organisation record. */
  async function pickClient(id: string) {
    setV((x) => ({ ...x, organisationId: id }));
    if (!id) return;
    try {
      const o = await get<{ name: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null }>(`/organisations/${id}`);
      setV((x) => ({ ...x, name: x.name || o.name, contactName: o.contactName ?? '', email: o.contactEmail ?? '', phone: o.contactPhone ?? '', whatsapp: o.contactPhone ?? '' }));
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }

  const canSave = Boolean(v.name.trim() && v.groupName && v.type && okAmount(v.dr) && okAmount(v.cr));
  return (
    <Modal wide title={l ? `Edit ${l.name}` : 'New ledger'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!canSave} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Ledger name *" span><input value={v.name} onChange={set('name')} /></Field>
        <Field label="Under *">
          <GroupPicker value={v.groupName} options={options} disabled={Boolean(l?.cashBank)} onPick={(g) => setV({ ...v, groupName: g.name, type: g.type ?? l?.type ?? '' })} />
        </Field>
        {!l && v.groupName && !known && (
          <Field label="New group is for *" hint="What kind of ledgers will sit in this group?">
            <Select value={v.type} onChange={(x) => setV({ ...v, type: x })} options={LEDGER_TYPES.map((t) => ({ value: t, label: label(t) }))} placeholder="Choose" />
          </Field>
        )}
        <Field label="Subtype (optional)">
          <input list="ledger-subtypes" value={v.subtype} onChange={set('subtype')} placeholder="e.g. Indirect Expense, Bank, Sundry Debtors…" />
          <datalist id="ledger-subtypes">{SUBTYPES.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Client (optional)" hint="Fills the contact details below from the client">
          <Select value={v.organisationId} onChange={pickClient} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="No client" />
        </Field>
        <Field label="Email"><input type="email" value={v.email} onChange={set('email')} placeholder="contact@example.com" /></Field>
        <Field label="Phone"><input value={v.phone} onChange={set('phone')} inputMode="tel" /></Field>
        <Field label="WhatsApp No"><input value={v.whatsapp} onChange={set('whatsapp')} inputMode="tel" /></Field>
        <Field label="Contact person name"><input value={v.contactName} onChange={set('contactName')} /></Field>
        <Field label="TIN (optional)" hint="Taxpayer identification number, printed on invoices"><input value={v.tin} onChange={set('tin')} inputMode="numeric" maxLength={20} /></Field>
        <Field label="Address (optional)" span><input value={v.address} onChange={set('address')} placeholder="Street, city, state, PIN" /></Field>
        <Field label="Opening balance Dr"><input inputMode="decimal" value={v.dr} onChange={set('dr')} placeholder="0.00" /></Field>
        <Field label="Opening balance Cr"><input inputMode="decimal" value={v.cr} onChange={set('cr')} placeholder="0.00" /></Field>
        {l && <Field label="Code"><input value={v.code} onChange={set('code')} inputMode="numeric" /></Field>}
        {kind === 'bank' && (
          <>
            <Field label="Bank name"><input value={v.bankName} onChange={set('bankName')} /></Field>
            <Field label="Account last 4"><input value={v.last4} maxLength={4} onChange={set('last4')} /></Field>
          </>
        )}
        {l && !l.isControl && (
          <Field label="Status">
            <label className="check" style={{ height: 44 }}><input type="checkbox" checked={v.isActive} onChange={set('isActive')} /> Active</label>
          </Field>
        )}
      </div>
    </Modal>
  );
}

// ---------- unders (ledger groups) ----------

export interface Under { id: string; code: string | null; name: string; type: string; parentId: string | null; parent: string | null; isSystem: boolean; ledgers: number; children: number }

/** Unders in tree order (by code, then name) with their depth, for indenting. */
function underTree(all: Under[]) {
  const kids = new Map<string | null, Under[]>();
  const ids = new Set(all.map((g) => g.id));
  for (const g of all) {
    const p = g.parentId && ids.has(g.parentId) ? g.parentId : null;
    kids.set(p, [...(kids.get(p) ?? []), g]);
  }
  const order = (a: Under, b: Under) => (a.code ?? '~').localeCompare(b.code ?? '~') || a.name.localeCompare(b.name);
  const out: Array<{ g: Under; depth: number }> = [];
  const walk = (p: string | null, depth: number) => {
    for (const g of (kids.get(p) ?? []).sort(order)) {
      out.push({ g, depth });
      walk(g.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function Unders() {
  const q = useQ<Under[]>(['unders'], '/accounting/groups');
  const { can } = useAuth();
  const [edit, setEdit] = useState<Under | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [gone, setGone] = useState<Under | null>(null);
  // Unders whose sub-unders are folded away.
  const [shut, setShut] = useState<Set<string>>(new Set());
  const ref = useEnter(q.data);
  const delM = useM((id: string) => del(`/accounting/groups/${id}`), { ok: 'Under deleted', invalidate: [['unders']], onDone: () => setGone(null) });
  const needle = search.trim().toLowerCase();
  const tree = useMemo(() => underTree(q.data ?? []), [q.data]);
  const byId = useMemo(() => new Map((q.data ?? []).map((g) => [g.id, g])), [q.data]);
  // Hidden when any under above it is folded (searching shows every match).
  const folded = (g: Under) => {
    for (let p = g.parentId ? byId.get(g.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) if (shut.has(p.id)) return true;
    return false;
  };
  const matches = tree.filter(({ g }) => !needle || g.name.toLowerCase().includes(needle) || (g.code ?? '').toLowerCase().includes(needle) || (g.parent ?? '').toLowerCase().includes(needle));
  const shown = needle ? matches : matches.filter(({ g }) => !folded(g));
  const parents = tree.filter(({ g }) => g.children > 0).map(({ g }) => g.id);
  const toggle = (id: string) => setShut((x) => {
    const n = new Set(x);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Unders" sub="The groups that ledgers sit under, such as Bank Accounts, Sundry Debtors or Indirect Expenses. Any under without ledgers or sub-unders can be deleted.">
        {can('accounting', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New under</Btn>}
      </PageHead>
      <div className="toolbar" data-a>
        <SearchBox value={search} onChange={setSearch} placeholder="Search unders" />
        {q.data && <span className="mut" style={{ fontSize: 13 }}>{matches.length} of {q.data.length}</span>}
        {parents.length > 0 && !needle && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <Btn small kind="ghost" onClick={() => setShut(new Set())}>Expand all</Btn>
            <Btn small kind="ghost" onClick={() => setShut(new Set(parents))}>Collapse all</Btn>
          </span>
        )}
      </div>
      <Card flat>
        <Loading q={q}>
          {() =>
            shown.length === 0 ? (
              <Empty icon="tag" title="No unders found" />
            ) : (
              <div className="tw fit">
                <table>
                  <thead><tr><th>Code</th><th>Under</th><th>Sits under</th><th className="r">Ledgers</th><th /></tr></thead>
                  <tbody>
                    {LEDGER_TYPES.map((t) => {
                      const rows = shown.filter(({ g }) => g.type === t);
                      if (rows.length === 0) return null;
                      return (
                        <Fragment key={t}>
                          <tr className="grp"><td colSpan={5}>{label(t)}</td></tr>
                          {rows.map(({ g, depth }) => (
                            <tr key={g.id}>
                              <td className="mut" style={{ fontVariantNumeric: 'tabular-nums' }}>{g.code ?? ''}</td>
                              <td>
                                <div className="ut">
                                  {!needle && Array.from({ length: depth }, (_, k) => <span key={k} className="ut-rail" aria-hidden />)}
                                  {g.children > 0 && !needle ? (
                                    <button type="button" className={`ut-tog ${shut.has(g.id) ? '' : 'open'}`} onClick={() => toggle(g.id)} aria-expanded={!shut.has(g.id)} aria-label={`${shut.has(g.id) ? 'Show' : 'Hide'} sub-unders of ${g.name}`}>
                                      <Icon n="right" />
                                    </button>
                                  ) : (
                                    <span className="ut-dot" aria-hidden />
                                  )}
                                  <span className={depth === 0 ? 'ut-main' : 'ut-sub'}>{g.name}</span>
                                  {g.children > 0 && <span className="pill mu">{g.children} sub-under{g.children === 1 ? '' : 's'}</span>}
                                  {g.isSystem && <span className="pill mu">Cash and bank books</span>}
                                </div>
                              </td>
                              <td className="mut">{g.parent ?? 'Primary'}</td>
                              <td className="r">{g.ledgers || ''}</td>
                              <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                                {can('accounting', 'edit') && <Btn small kind="ghost" icon="edit" onClick={() => setEdit(g)}>Edit</Btn>}
                                {can('accounting', 'delete') && !g.isSystem && g.ledgers === 0 && g.children === 0 && <Btn small kind="ghost" icon="trash" onClick={() => setGone(g)}>Delete</Btn>}
                              </td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {edit && <UnderModal g={edit === 'new' ? null : edit} all={q.data ?? []} onClose={() => setEdit(null)} />}
      {gone && (
        <Modal title={`Delete ${gone.name}?`} onClose={() => setGone(null)} footer={<><Btn onClick={() => setGone(null)}>Cancel</Btn><Btn kind="d" icon="trash" busy={delM.isPending} onClick={() => delM.mutate(gone.id)}>Delete</Btn></>}>
          <p style={{ margin: 0 }}>No ledger uses this under, so it can be removed.</p>
        </Modal>
      )}
    </div>
  );
}

function UnderModal({ g, all, onClose }: { g: Under | null; all: Under[]; onClose: () => void }) {
  const [v, setV] = useState({ name: g?.name ?? '', code: g?.code ?? '', type: g?.type ?? '', parentId: g?.parentId ?? '' });
  // Not itself, and not one of its own sub-unders (that would make a loop).
  const below = new Set<string>();
  if (g) {
    const add = (id: string) => all.filter((x) => x.parentId === id).forEach((x) => (below.add(x.id), add(x.id)));
    add(g.id);
  }
  const parents = underTree(all).filter(({ g: x }) => x.id !== g?.id && !below.has(x.id) && (!v.type || x.type === v.type));
  const typeLocked = Boolean(g && (g.ledgers > 0 || g.children > 0 || g.isSystem));
  const m = useM(
    () =>
      g
        ? patch(`/accounting/groups/${g.id}`, { name: v.name.trim(), code: v.code.trim() || null, parentId: v.parentId || null, ...(v.type !== g.type ? { type: v.type } : {}) })
        : post('/accounting/groups', { name: v.name.trim(), code: v.code.trim() || null, type: v.type, parentId: v.parentId || null }),
    { ok: g ? 'Under saved' : 'Under created', invalidate: [['unders'], ['ledgers']], onDone: onClose },
  );
  const canSave = Boolean(v.name.trim() && v.type);
  return (
    <Modal title={g ? `Edit ${g.name}` : 'New under'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!canSave} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Name *"><input value={v.name} maxLength={60} disabled={Boolean(g?.isSystem)} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Office expenses" /></Field>
        <Field label="Code (optional)" hint="e.g. 6011"><input value={v.code} maxLength={12} onChange={(e) => setV({ ...v, code: e.target.value })} /></Field>
        <Field label="Holds ledgers of type *" hint={typeLocked ? 'Fixed while it has ledgers or sub-unders' : undefined}>
          <Select value={v.type} disabled={typeLocked} onChange={(x) => setV({ ...v, type: x, parentId: '' })} options={LEDGER_TYPES.map((t) => ({ value: t, label: label(t) }))} placeholder="Choose" />
        </Field>
        <Field label="Sits under (optional)">
          <Select value={v.parentId} onChange={(x) => setV({ ...v, parentId: x })} options={parents.map(({ g: p, depth }) => ({ value: p.id, label: `${'  '.repeat(depth)}${p.name}`, hint: p.code ?? undefined }))} placeholder="Primary (top level)" />
        </Field>
      </div>
      {g && g.ledgers > 0 && v.name.trim() !== g.name && <p className="mut" style={{ fontSize: 13 }}>Renaming moves its {g.ledgers} ledger{g.ledgers === 1 ? '' : 's'} to the new name.</p>}
    </Modal>
  );
}

// ---------- ledger statement ----------

export function LedgerStatement() {
  const { id } = useParams();
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(today());
  const q = useQ<any>(['statement', id], `/accounting/ledgers/${id}/statement`, { from, to });
  const nav = useNavigate();
  // PDF: render every line (no "Show more"), then open the print dialog.
  const [printing, setPrinting] = useState(false);
  const printPdf = () => {
    setPrinting(true);
    setTimeout(() => (window.print(), setPrinting(false)), 80);
  };
  const ref = useEnter(q.data?.ledger?.id);
  return (
    <Loading q={q}>
      {() => {
        const s = q.data;
        const L = s.ledger;
        const shareText = [
          `Statement of account: ${L.name}`,
          `Period: ${date(from)} to ${date(to)}`,
          '',
          `Opening balance: ${amt(s.opening)} ${L.nature}`,
          `Debits: ${amt(s.totalDebit)}`,
          `Credits: ${amt(s.totalCredit)}`,
          `Closing balance: ${amt(s.closing)} ${L.nature}`,
          s.company?.name ? `\n${s.company.name}` : '',
        ].join('\n');
        return (
          <div ref={ref} className="doc-print" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a><Link to={L.cashBank ? `/staff/accounting/${L.cashBank.kind === 'cash' ? 'cash' : 'bank'}` : '/staff/accounting/ledgers'}>{L.cashBank ? (L.cashBank.kind === 'cash' ? 'Cash' : 'Bank') : 'Ledgers'}</Link> / {L.code}</div>
            <div className="noprint">
              <PageHead title={L.name} sub={`${L.code} · ${L.groupName} · ${label(L.type)}`}>
                <ExportButtons path={`/accounting/ledgers/${id}/statement`} name={`ledger-${L.code}-${from}-${to}`} query={{ from, to }} />
                <Btn small kind="p" icon="print" onClick={printPdf}>PDF</Btn>
                <ShareButton title={`Statement: ${L.name}`} text={shareText} />
              </PageHead>
            </div>
            <div className="toolbar noprint" data-a><DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} /></div>
            <DocHead
              title={L.cashBank ? (L.cashBank.kind === 'cash' ? 'Cash book' : 'Bank book') : 'Statement of account'}
              lines={[`Period: ${date(from)} to ${date(to)}`]}
              party={
                <>
                  <b>{L.name}</b> <span className="mut">({L.code}{L.cashBank?.bankName ? ` · ${L.cashBank.bankName}` : ''})</span>
                  {L.contactName && <div>{L.contactName}</div>}
                  {L.address && <div style={{ whiteSpace: 'pre-line' }}>{L.address}</div>}
                  {(L.phone || L.email) && <div className="mut">{[L.phone, L.email].filter(Boolean).join(' · ')}</div>}
                </>
              }
            />
            <div className="kpis">
              <Kpi icon="book" tone="p" value={`${amt(s.opening)} ${s.ledger.nature}`} label="Opening balance" />
              <Kpi icon="right" tone="g" value={amt(s.totalDebit)} label="Debits" />
              <Kpi icon="left" tone="c" value={amt(s.totalCredit)} label="Credits" />
              <Kpi icon="check" tone="v" value={`${amt(s.closing)} ${s.ledger.nature}`} label="Closing balance" />
            </div>
            <Card flat>
              <ShowMore items={s.lines} step={printing ? Math.max(s.lines.length, 1) : 100}>
                {(rows) => (
                  <div className="tw fit">
                    <table>
                      <thead><tr><th>Voucher</th><th>Particulars</th><th className="r">Debit</th><th className="r">Credit</th><th className="r">Balance</th></tr></thead>
                      <tbody>
                        <tr className="grp"><td colSpan={4}>Opening balance</td><td className="r">{amt(s.opening)}</td></tr>
                        {rows.map((l: any, i: number) => (
                          <tr key={i} className="cl" onClick={() => nav(`/staff/accounting/vouchers/${l.entryId}`)}>
                            <td style={{ whiteSpace: 'nowrap' }}><b>{l.entryNo}</b><div className="mut" style={{ fontSize: 12 }}>{date(l.date)} · {l.typeName}</div></td>
                            <td>{l.against}<div className="mut" style={{ fontSize: 12 }}>{l.memo || l.narration}{l.costCentre ? <span className="pill mu" style={{ marginLeft: 6 }}>{l.costCentre}</span> : null}</div></td>
                            <td className="r">{Number(l.debit) ? amt(l.debit) : ''}</td>
                            <td className="r">{Number(l.credit) ? amt(l.credit) : ''}</td>
                            <td className="r">{amt(l.balance)}</td>
                          </tr>
                        ))}
                        <tr className="tot"><td colSpan={2}>Closing balance</td><td className="r">{amt(s.totalDebit)}</td><td className="r">{amt(s.totalCredit)}</td><td className="r">{amt(s.closing)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </ShowMore>
            </Card>
            <DocFoot />
          </div>
        );
      }}
    </Loading>
  );
}

/** Cash books and bank books are separate pages: /staff/accounting/cash and /staff/accounting/bank. */
export function CashBank({ kind }: { kind: 'cash' | 'bank' }) {
  const q = useQ<Ledger[]>(['cash-bank'], '/accounting/cash-bank');
  const nav = useNavigate();
  const { can } = useAuth();
  const ref = useEnter(kind);
  const books = (q.data ?? []).filter((l) => l.cashBank?.kind === kind);
  const cash = kind === 'cash';
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title={cash ? 'Cash' : 'Bank'} sub={`Open a ${kind} book to see every receipt, payment and contra in it.`}>
        <Link className="btn s" to="/staff/accounting/vouchers"><Icon n="doc" size="sm" /> View vouchers</Link>
        {can('accounting', 'create') && (
          <>
            <Btn kind="g" icon="plus" onClick={() => nav(`/staff/accounting/vouchers/new?type=${kind}_receipt`)}>Receipt</Btn>
            <Btn kind="s" icon="plus" onClick={() => nav(`/staff/accounting/vouchers/new?type=${kind}_payment`)}>Payment</Btn>
            <Btn kind="w" icon="swap" onClick={() => nav('/staff/accounting/vouchers/new?type=contra')}>Contra</Btn>
            <Btn kind="s" icon="plus" onClick={() => nav(`/staff/accounting/vouchers/bulk?book=${kind}`)}>Multiple entry</Btn>
          </>
        )}
      </PageHead>
      <Loading q={q}>
        {() => books.length === 0 ? (
          <Card><Empty icon={cash ? 'money' : 'bank'} title={cash ? 'No cash books' : 'No bank accounts'} /></Card>
        ) : (
          <div className="cg">
            {books.map((l) => (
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
  const { q: bills, pager: billsPager } = usePagedQ<any>(['bills'], '/accounting/bills');
  const vendors = useQ<any[]>(['vendors'], '/accounting/vendors');
  const [modal, setModal] = useState<'' | 'bill' | 'vendor'>('');
  const [editVendor, setEditVendor] = useState<any | null>(null);
  const [doc, setDoc] = useState<any | null>(null);
  const [pay, setPay] = useState<any>(null);
  const [voidB, setVoidB] = useState<any>(null);
  const [hist, setHist] = useState<any>(null);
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
              bills.data!.total === 0 ? <Empty icon="doc" title="No bills" /> : (
                <PageOf rows={bills.data!.items} pager={billsPager}>
                  {(rows) => (
                    <div className="tw fit">
                      <table>
                        <thead><tr><th>Bill</th><th>Expense</th><th>Due</th><th>Status</th><th className="r">Amount</th><th /></tr></thead>
                        <tbody>
                          {rows.map((b) => (
                            <tr key={b.id}>
                              <td><b>{b.billNo}</b> · {b.vendor}<div className="mut" style={{ fontSize: 12 }}>{b.entryNo}{b.paymentEntryNo ? ` · ${b.paymentEntryNo}` : ''}</div></td>
                              <td>{b.expenseLedger}{b.candidateName ? <div className="mut" style={{ fontSize: 12 }}>{b.candidateName}</div> : null}</td>
                              <td style={{ whiteSpace: 'nowrap' }}>{date(b.dueDate)}</td>
                              <td><Pill s={b.overdue ? 'overdue' : b.status} /></td>
                              <td className="r">{amt(b.amount)}</td>
                              <td>
                                <div className="acts" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap', gap: 6 }}>
                                {b.attachmentFileId && <Btn small kind="ghost" icon="eye" aria-label={`Document of ${b.billNo}`} title="View document" onClick={() => setDoc(b)} />}
                                {b.status === 'open' && can('accounting', 'create') && <Btn small kind="g" onClick={() => setPay(b)}>Pay</Btn>}
                                {b.status === 'open' && can('accounting', 'delete') && <Btn small kind="ghost" onClick={() => setVoidB(b)}>Void</Btn>}
                                <Btn small kind="ghost" icon="clock" aria-label={`History of ${b.billNo}`} onClick={() => setHist(b)} />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PageOf>
              )
            }
          </Loading>
        ) : (
          <Loading q={vendors}>
            {() =>
              vendors.data!.length === 0 ? <Empty icon="briefcase" title="No vendors" /> : (
                <Paged items={vendors.data!} size={25}>
                  {(rows) => (
                    <div className="tw fit">
                      <table>
                        <thead><tr><th>Vendor</th><th>Service</th><th>Phone</th><th>Email</th><th>Status</th><th /></tr></thead>
                        <tbody>
                          {rows.map((v) => (
                            <tr key={v.id}>
                              <td><b>{v.name}</b></td><td>{v.service ?? '–'}</td><td>{v.phone ?? '–'}</td><td>{v.email ?? '–'}</td><td><Pill s={v.status} /></td>
                              <td>{can('accounting', 'edit') && <Btn small kind="ghost" icon="edit" onClick={() => setEditVendor(v)}>Edit</Btn>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Paged>
              )
            }
          </Loading>
        )}
      </Card>
      {modal === 'vendor' && <VendorModal onClose={() => setModal('')} onDone={() => (setModal(''), vendors.refetch())} />}
      {editVendor && <VendorModal vendor={editVendor} onClose={() => setEditVendor(null)} onDone={() => (setEditVendor(null), vendors.refetch(), bills.refetch())} />}
      {doc && (
        <Modal wide title={`${doc.billNo} · ${doc.vendor}`} onClose={() => setDoc(null)} footer={<FileButton id={doc.attachmentFileId}>Open full size</FileButton>}>
          <div className="docview"><FilePreview id={doc.attachmentFileId} alt={`Bill copy ${doc.billNo}`} /></div>
        </Modal>
      )}
      {modal === 'bill' && <BillModal vendors={vendors.data ?? []} onClose={() => setModal('')} onDone={() => (setModal(''), bills.refetch())} />}
      {pay && <PayBill b={pay} onClose={() => setPay(null)} onDone={() => (setPay(null), bills.refetch())} />}
      {voidB && <ReasonModal title={`Void ${voidB.billNo}`} action="Void bill" busy={voidM.isPending} onClose={() => setVoidB(null)} onSubmit={(r) => voidM.mutate(r)} />}
      {hist && <ItemHistoryModal type="bill" id={hist.id} title={`History of ${hist.billNo}`} onClose={() => setHist(null)} />}
    </div>
  );
}

/** New vendor, or edit one (name, service, contact and status). */
function VendorModal({ vendor, onClose, onDone }: { vendor?: any; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ name: vendor?.name ?? '', service: vendor?.service ?? '', phone: vendor?.phone ?? '', email: vendor?.email ?? '', status: vendor?.status ?? 'active' });
  const body = { name: v.name.trim(), service: v.service.trim() || null, phone: v.phone.trim() || null, email: v.email.trim() || null };
  const m = useM(() => (vendor ? patch(`/accounting/vendors/${vendor.id}`, { ...body, status: v.status }) : post('/accounting/vendors', body)), { ok: vendor ? 'Vendor updated' : 'Vendor added', onDone });
  return (
    <Modal title={vendor ? `Edit ${vendor.name}` : 'New vendor'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!v.name.trim()} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        {(['name', 'service', 'phone', 'email'] as const).map((k) => <Field key={k} label={label(k)}><input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}
        {vendor && (
          <Field label="Status">
            <Select value={v.status} onChange={(x) => setV({ ...v, status: x })} options={[{ value: 'active', label: 'Active' }, { value: 'on_hold', label: 'On hold' }, { value: 'suspended', label: 'Suspended' }]} />
          </Field>
        )}
      </div>
    </Modal>
  );
}

function BillModal({ vendors, onClose, onDone }: { vendors: any[]; onClose: () => void; onDone: () => void }) {
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const ref = useQ<{ costCategories: Array<{ code: string; name: string }> }>(['reference'], '/reference');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const [v, setV] = useState({ vendorId: '', expenseAccountId: '', billDate: today(), dueDate: '', amount: '', candidateId: '', costCategory: '', notes: '', attachmentFileId: '', costCentreId: '' });
  const m = useM(() => post('/accounting/bills', { ...v, dueDate: v.dueDate || undefined, candidateId: v.candidateId || null, costCategory: v.costCategory || null, notes: v.notes || null, attachmentFileId: v.attachmentFileId || null, costCentreId: v.costCentreId || null }), { ok: 'Bill posted', onDone });
  return (
    <Modal wide title="New vendor bill" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Post bill</Btn>}>
      <div className="fg">
        <Field label="Vendor"><Select value={v.vendorId} onChange={(x) => setV({ ...v, vendorId: x })} options={vendors.map((x) => ({ value: x.id, label: x.name }))} placeholder="Choose" /></Field>
        <Field label="Expense ledger"><Select value={v.expenseAccountId} onChange={(x) => setV({ ...v, expenseAccountId: x })} options={(ledgers.data ?? []).filter((l) => l.type === 'expense').map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))} placeholder="Choose" /></Field>
        <Field label="Amount (USD)"><input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Bill date"><DateInput value={v.billDate} onChange={(e) => setV({ ...v, billDate: e.target.value })} /></Field>
        <Field label="Due date" hint="Default 30 days"><DateInput value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></Field>
        <Field label="For candidate"><Select value={v.candidateId} onChange={(x) => setV({ ...v, candidateId: x })} options={(cands.data?.items ?? []).map((c) => ({ value: c.id, label: `${c.fullName} · ${c.refNo}` }))} placeholder="Not for a candidate" /></Field>
        {v.candidateId && <Field label="Cost type (to bill the client)"><Select value={v.costCategory} onChange={(x) => setV({ ...v, costCategory: x })} options={(ref.data?.costCategories ?? []).map((c) => ({ value: c.code, label: c.name }))} placeholder="Do not bill" /></Field>}
        <Field label="Cost centre"><CostCentreSelect value={v.costCentreId} onChange={(x) => setV({ ...v, costCentreId: x })} /></Field>
        <Field label="Notes" span><input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
      <FileDrop paste kind="receipt" accept="image/*,application/pdf" label="Bill copy" previewId={v.attachmentFileId || null} onUploaded={(id) => setV((x) => ({ ...x, attachmentFileId: id }))} />
      {v.attachmentFileId && (
        <div className="docview" style={{ marginTop: 10 }}>
          <FilePreview id={v.attachmentFileId} alt="Bill copy" />
          <button type="button" className="btn sm ghost docview-x" onClick={() => setV({ ...v, attachmentFileId: '' })}>Remove</button>
        </div>
      )}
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
        <Field label="Paid on"><DateInput value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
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
            <Field label="Statement date"><DateInput value={start.statementDate} onChange={(e) => setStart({ ...start, statementDate: e.target.value })} /></Field>
            <Field label="Statement closing balance"><input inputMode="decimal" value={start.statementBalance} onChange={(e) => setStart({ ...start, statementBalance: e.target.value })} /></Field>
            <div style={{ alignSelf: 'end' }}><Btn kind="p" busy={startM.isPending} disabled={!start.accountId || !start.statementBalance} onClick={() => startM.mutate(undefined)}>Start</Btn></div>
          </div>
        </Card>
      )}
      <Card flat>
        <Loading q={list}>
          {() =>
            list.data!.length === 0 ? <Empty icon="bank" title="No reconciliations yet" /> : (
              <Paged items={list.data!} size={25}>
                {(rows) => (
                  <div className="tw fit">
                    <table>
                      <thead><tr><th>Bank</th><th>Statement date</th><th className="r">Statement</th><th className="r">Book</th><th className="r">Difference</th><th>Status</th></tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id} className="cl" onClick={() => setOpen(r.id)}>
                            <td>{r.account}</td><td>{date(r.statementDate)}</td><td className="r">{amt(r.statementBalance)}</td><td className="r">{amt(r.bookBalance)}</td><td className="r">{amt(r.difference)}</td><td><Pill s={r.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Paged>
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
              <div className="tw fit">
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
