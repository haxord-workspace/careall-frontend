import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { HistoryCard, LockNotice, useControls } from '../../components/controls';
import { FileDrop } from '../../components/files';
import { ShareButton } from '../../components/share';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, Paged, DateInput, usePagedQ, PageOf } from '../../components/ui';
import { get, patch, post } from '../../lib/api';
import { CostCentreSelect, CostCentreShares, blankShare, shareRow, shareValue, sharesProblem, useCostCentres, type CcShareRow } from './costcentres';
import type { Ledger } from './accounting';
import { useAuth } from '../../lib/auth';
import { amt, date, label, money, today } from '../../lib/format';

interface InvRow {
  id: string;
  invoiceNo: string;
  kind: 'placement' | 'general';
  issueDate: string;
  dueDate: string;
  total: string;
  status: string;
  balance?: string;
  organisation: string;
  partner: string | null;
  candidateRef: string;
  candidateName: string;
  /** Set while the client says they have paid and staff have not decided yet. */
  clientReportedPaidAt: string | null;
}

export function Invoices() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('status') ?? (sp.get('tab') === 'unbilled' ? 'unbilled' : 'all');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const dq = useDebounced(q);
  const { q: list, pager } = usePagedQ<InvRow>(['invoices'], tab === 'unbilled' ? null : '/invoices', { status: tab === 'all' ? undefined : tab, q: dq || undefined, kind: kind || undefined });
  const unbilled = useQ<Array<{ placementId: string; candidateId: string; status: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string; selectedAt: string }>>(['unbilled'], tab === 'unbilled' ? '/invoices/unbilled' : null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(tab);
  const [newOpen, setNewOpen] = useState<'' | 'new' | 'bulk' | 'opening'>('');
  const [preset, setPreset] = useState('');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Invoices" sub="Candidate invoices (placement fee, costs Careall paid, and VAT) and other invoices such as office services.">
        {can('invoices', 'create') && <Btn kind="s" icon="plus" onClick={() => nav('/staff/accounting/vouchers/bulk?kind=invoice')}>Multiple entry</Btn>}
        {can('invoices', 'create') && <Btn kind="s" icon="clip" onClick={() => setNewOpen('opening')}>Opening balance</Btn>}
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => (setPreset(''), setNewOpen('new'))}>New invoice</Btn>}
      </PageHead>
      {newOpen === 'new' && <InvoiceForm presetCandidate={preset} onClose={() => setNewOpen('')} onDone={(id) => nav(`/staff/accounting/invoices/${id}`)} />}
      {newOpen === 'opening' && <OpeningModal onClose={() => setNewOpen('')} onDone={(id) => nav(`/staff/accounting/invoices/${id}`)} />}
      <div className="toolbar" data-a>
        <Tabs
          value={tab}
          onChange={(v) => setSp(v === 'all' ? {} : v === 'unbilled' ? { tab: 'unbilled' } : { status: v })}
          items={[
            ['all', 'All'],
            ['unbilled', 'Ready to bill'],
            ['draft', 'Draft'],
            ['sent', 'Sent'],
            ['overdue', 'Overdue'],
            ['paid', 'Paid'],
            ['void', 'Void'],
          ]}
        />
        {tab !== 'unbilled' && (
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Invoice, candidate or client" />
            <Select className="inp" value={kind} onChange={setKind} aria-label="Invoice kind" placeholder="All invoices" options={[{ value: 'placement', label: 'Candidate invoices' }, { value: 'general', label: 'Other invoices' }]} />
          </>
        )}
      </div>
      <Card flat>
        {tab === 'unbilled' ? (
          <Loading q={unbilled}>
            {() =>
              unbilled.data!.length === 0 ? (
                <Empty icon="check" title="Every active placement is invoiced" />
              ) : (
                <Paged items={unbilled.data!} size={25}>
                  {(rows) => (
                    <div className="tw">
                      <table>
                        <thead>
                          <tr><th>Candidate</th><th>Client</th><th>Status</th><th className="r">Unbilled costs</th><th /></tr>
                        </thead>
                        <tbody>
                          {rows.map((u) => (
                            <tr key={u.placementId}>
                              <td><b>{u.candidateName}</b> <span className="mut">{u.candidateRef}</span></td>
                              <td>{u.organisation}</td>
                              <td><Pill s={u.status} /></td>
                              <td className="r">{money(u.unbilledCosts)}</td>
                              <td>{can('invoices', 'create') && <Btn small kind="p" onClick={() => (setPreset(u.candidateId), setNewOpen('new'))}>Create invoice</Btn>}</td>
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
        ) : (
          <Loading q={list}>
            {() =>
              list.data!.total === 0 ? (
                <Empty icon="doc" title="No invoices" />
              ) : (
                <PageOf rows={list.data!.items} pager={pager}>
                  {(rows) => (
                    <div className="tw">
                      <table>
                        <thead>
                          <tr><th>Invoice</th><th>Candidate</th><th>Client</th><th>Issued</th><th>Due</th><th>Status</th><th className="r">Total</th><th className="r">Balance</th></tr>
                        </thead>
                        <tbody>
                          {rows.map((i) => (
                            <tr key={i.id} className="cl" onClick={() => nav(`/staff/accounting/invoices/${i.id}`)}>
                              <td><b>{i.invoiceNo}</b></td>
                              <td>{i.candidateName ? <>{i.candidateName} <span className="mut">{i.candidateRef}</span></> : <span className="pill mu">Other</span>}</td>
                              <td>{i.organisation}{i.partner ? ` · ${i.partner}` : ''}</td>
                              <td>{date(i.issueDate)}</td>
                              <td>{date(i.dueDate)}</td>
                              <td>
                                <Pill s={i.status} />
                                {i.clientReportedPaidAt && <span className="pill ok" style={{ marginLeft: 6 }}>Client says paid</span>}
                              </td>
                              <td className="r"><b>{money(i.total)}</b></td>
                              <td className="r">{i.status === 'sent' && i.balance ? money(i.balance) : ''}</td>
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
        )}
      </Card>
    </div>
  );
}

const ledgerOpt = (l: Ledger) => ({ value: l.id, label: `${l.code} · ${l.name}`, hint: l.groupName });

/** Ledgers an invoice can use: bill-to (active asset ledgers that are not cash or bank) and income ledgers. */
function useInvoiceLedgers() {
  const q = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const active = (q.data ?? []).filter((l) => l.isActive);
  const billTo = active.filter((l) => l.type === 'asset' && !l.cashBank);
  return {
    loading: q.isLoading,
    billTo: billTo.map(ledgerOpt),
    income: active.filter((l) => l.type === 'income'),
    /** The ledger linked to a client (Ledgers › client), if there is one. */
    forClient: (orgId: string) => billTo.find((l) => l.organisationId === orgId)?.id ?? '',
    /** Only the ledgers linked to this client. */
    ofClient: (orgId: string) => billTo.filter((l) => l.organisationId === orgId).map(ledgerOpt),
  };
}

export interface InvoiceData {
  id: string;
  invoiceNo: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  placementFee: string;
  reimbursedCosts: string;
  subtotal: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  status: string;
  displayStatus: string;
  notes: string | null;
  kind: 'placement' | 'general';
  placementId: string | null;
  candidateId: string | null;
  organisationId: string | null;
  customerName: string | null;
  customerDetails: string | null;
  receivableAccountId?: string | null;
  incomeAccountId?: string | null;
  receivableAccount?: string | null;
  incomeAccount?: string | null;
  lines: Array<{ id: string; lineNo: number; kind: string; description: string; amount: string; costId: string | null; accountId?: string | null; accountName?: string | null; costCentreId?: string | null; costCentre?: string | null; quantity?: string | null; rate?: string | null; shownAmount?: string | null; shownPercent?: string | null }>;
  organisation: { id?: string | null; name: string; shortName: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null; country?: string | null };
  partner: string | null;
  candidate: { refNo: string; fullName: string } | null;
  payment: null | { paidOn: string; method: string; reference: string | null; amount: string; account?: string };
  paidAmount: string;
  creditedAmount: string;
  balance: string;
  /** Staff also see cancelled receipts and credit notes (marked cancelled); clients see only live ones. */
  payments: Array<{ id: string; paidOn: string; method: string; reference: string | null; amount: string; account?: string; journalEntryId: string; cancelled?: boolean; cancelReason?: string | null }>;
  creditNotes: Array<{ id: string; creditNo: string; issueDate: string; amount: string; taxAmount: string; reason: string; account?: string; cancelled?: boolean; cancelReason?: string | null }>;
  /** A client balance brought in from before Careall. */
  isOpening?: boolean;
  company: { name: string; address: string; phone?: string; email?: string; website?: string; logoUrl?: string | null };
  /** Letter text, bank details, signer and seal (from Settings › Invoice letter). */
  letter?: { intro: string; closing: string; signatory: string; signatoryTitle: string; bank: { holder: string; bank: string; account: string; branch: string; swift: string }; seal: string | null };
  vouchers: Array<{ id: string; entryNo: string; type: string; date: string }>;
  /** The client's report that they have paid outside the app (open until staff decide). */
  clientPaidAt?: string | null;
  clientPaidOn?: string | null;
  clientPaidRef?: string | null;
}

/** The printable invoice. Same layout for staff and clients. */
export function InvoiceView({ i }: { i: InvoiceData }) {
  const c = i.company;
  const L = i.letter;
  const lines = i.lines.filter((l) => l.kind !== 'tax');
  // Item amounts (one per cost centre) are for information; the subtotal and total below are the invoice's own.
  const shown = lines.some((l) => l.shownAmount != null);
  const bank = L?.bank;
  const settled = Number(i.paidAmount ?? 0) + Number(i.creditedAmount ?? 0) > 0;
  const bankRows: Array<[string, string]> = bank
    ? ([['Account Holder Name', bank.holder], ['Bank Name', bank.bank], ['Account Number', bank.account], ['Branch Name', bank.branch], ['SWIFT Code', bank.swift]] as Array<[string, string]>).filter(([, v]) => v)
    : [];
  return (
    <div className="inv inv-s" data-a>
      <header className="iv-head">
        <div className="iv-co">
          {c.logoUrl ? <img src={c.logoUrl} alt={c.name} className="iv-logo" /> : <span className="iv-mark">{c.name.slice(0, 1)}</span>}
          <div className="iv-coname">{c.name}</div>
          {c.address && <div className="iv-mut">{c.address}</div>}
        </div>
        <div className="iv-title">
          <h2>INVOICE</h2>
          <div className="iv-no">{i.invoiceNo}</div>
          <div className="iv-mut">Issued {date(i.issueDate)} · Due {date(i.dueDate)}</div>
          <Pill s={i.displayStatus} />
        </div>
      </header>

      <section className="iv-parties">
        <div>
          <div className="iv-lbl">Bill to</div>
          <div className="iv-name">{i.organisation.name}</div>
          {i.organisation.country && <div className="iv-mut">{i.organisation.country}</div>}
          {i.partner && <div className="iv-mut">{i.partner}</div>}
          {i.customerDetails && <div className="iv-mut" style={{ whiteSpace: 'pre-line' }}>{i.customerDetails}</div>}
          {[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone].some(Boolean) && (
            <div className="iv-mut">{[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone].filter(Boolean).join(' · ')}</div>
          )}
        </div>
        {i.candidate && (
          <div>
            <div className="iv-lbl">Candidate</div>
            <div className="iv-name">{i.candidate.fullName}</div>
            <div className="iv-mut">{i.candidate.refNo}</div>
          </div>
        )}
      </section>

      <table className="iv-items">
        <thead>
          <tr><th style={{ width: 56 }}>#</th><th>Item</th>{shown && <th className="r">Amount</th>}</tr>
        </thead>
        <tbody>
          {lines.map((l, n) => (
            <tr key={l.id}>
              <td>{n + 1}</td>
              <td>
                {l.description}
                {l.quantity && Number(l.quantity) !== 1 && <div className="iv-mut iv-sm">× {Number(l.quantity)}</div>}
              </td>
              {shown && <td className="r">{l.shownAmount != null ? amt(l.shownAmount) : ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="iv-totals">
        <div className="iv-trow"><span>Subtotal</span><span>{amt(i.subtotal)}</span></div>
        {Number(i.taxAmount) > 0 && <div className="iv-trow"><span>VAT {Number(i.taxRate).toFixed(2)}%</span><span>{amt(i.taxAmount)}</span></div>}
        <div className="iv-grand"><span>Total</span><span>{money(i.total, i.currency)}</span></div>
        {(i.creditNotes ?? []).filter((cn) => !cn.cancelled).map((cn) => (
          <div key={cn.id} className="iv-trow"><span>Credit note {cn.creditNo}</span><span>-{amt(cn.amount)}</span></div>
        ))}
        {(i.payments ?? []).filter((p) => !p.cancelled).map((p) => (
          <div key={p.id} className="iv-trow"><span>Paid {date(p.paidOn)} · {label(p.method)}</span><span>-{amt(p.amount)}</span></div>
        ))}
        {settled && <div className="iv-grand"><span>Balance due</span><span>{money(i.balance, i.currency)}</span></div>}
      </div>

      {bankRows.length > 0 && (
        <section className="iv-pay">
          <div className="iv-lbl iv-paylbl"><Icon n="bank" size="sm" /> Payment details</div>
          <div className="iv-paygrid">
            {bankRows.map(([k, v]) => (
              <div key={k}><div className="iv-mut iv-sm">{k}</div><b>{v}</b></div>
            ))}
          </div>
        </section>
      )}

      {i.notes && <p className="iv-mut" style={{ margin: 0 }}>{i.notes}</p>}

      <footer className="iv-foot">
        <div className="iv-mut iv-sm">Please quote {i.invoiceNo} with your transfer.</div>
        {L?.seal && <img src={L.seal} alt="Company seal" className="iv-seal" />}
      </footer>
    </div>
  );
}

/** The invoice as plain text for WhatsApp or email, bank details included. */
export function invoiceShareText(i: InvoiceData) {
  const b = i.letter?.bank;
  return [
    `Invoice ${i.invoiceNo}`,
    `To: ${i.organisation.name}${i.organisation.country ? `, ${i.organisation.country}` : ''}`,
    i.candidate ? `Candidate: ${i.candidate.fullName} (${i.candidate.refNo})` : null,
    `Date: ${date(i.issueDate)} · Due: ${date(i.dueDate)}`,
    '',
    ...i.lines.filter((l) => l.kind !== 'tax').map((l, n) => `${n + 1}. ${l.description}${l.quantity && Number(l.quantity) !== 1 ? ` × ${Number(l.quantity)}` : ''}${l.shownAmount != null ? `: ${amt(l.shownAmount)}` : ''}`),
    '',
    Number(i.taxAmount) > 0 ? `VAT ${Number(i.taxRate)}%: ${amt(i.taxAmount)}` : null,
    `Total: ${money(i.total, i.currency)}`,
    Number(i.paidAmount ?? 0) + Number(i.creditedAmount ?? 0) > 0 ? `Balance due: ${money(i.balance, i.currency)}` : null,
    ...(b && (b.account || b.bank)
      ? ['', 'Bank Details', b.holder && `Account Holder Name: ${b.holder}`, b.bank && `Bank Name: ${b.bank}`, b.account && `Account Number: ${b.account}`, b.branch && `Branch Name: ${b.branch}`, b.swift && `SWIFT Code: ${b.swift}`]
      : []),
    '',
    `Please quote ${i.invoiceNo} with your payment.`,
    '',
    'Best regards,',
    i.letter?.signatory || null,
    i.company.name,
  ].filter((x): x is string => typeof x === 'string').join('\n');
}

export function InvoiceDetail() {
  const { id } = useParams();
  const q = useQ<InvoiceData>(['invoice', id], `/invoices/${id}`);
  const { can } = useAuth();
  const [modal, setModal] = useState<'' | 'pay' | 'void' | 'edit' | 'reject' | 'credit'>('');
  const [undo, setUndo] = useState<null | { kind: 'receipt' | 'credit'; id: string; label: string }>(null);
  const reload = () => q.refetch();
  const ref = useEnter(q.data?.status);
  const send = useM(() => post<{ entryNo: string }>(`/invoices/${id}/send`), { ok: (r) => `Sent. Sales voucher ${r.entryNo} posted.`, onDone: reload });
  const voidM = useM((reason: string) => post(`/invoices/${id}/void`, { reason }), { ok: 'Invoice voided', onDone: () => (setModal(''), reload(), ctl.refetch()) });
  const reject = useM((reason: string) => post(`/invoices/${id}/client-report/reject`, { reason }), { ok: 'The client has been told the payment was not received', invalidate: [['badges']], onDone: () => (setModal(''), reload(), ctl.refetch()) });
  const ctl = useControls('invoice', id);
  const locked = Boolean(ctl.data?.lock.locked);
  const done = () => (setModal(''), reload(), ctl.refetch());
  const cancel = useM(
    (reason: string) => (undo!.kind === 'receipt' ? post<{ reversal: string }>(`/receivables/receipts/${undo!.id}/cancel`, { reason }) : post<{ reversal: string }>(`/receivables/credit-notes/${undo!.id}/cancel`, { reason })),
    { ok: (r) => `Cancelled. Reversal voucher ${r.reversal} posted.`, invalidate: [['invoices'], ['badges']], onDone: () => (setUndo(null), reload(), ctl.refetch()) },
  );
  return (
    <Loading q={q}>
      {() => {
        const i = q.data!;
        // Once money or a credit note is on it, an invoice is corrected with a credit note, not edited or voided.
        const settledSome = Number(i.paidAmount ?? 0) + Number(i.creditedAmount ?? 0) > 0;
        const editable = ['draft', 'sent'].includes(i.status) && !settledSome && !i.isOpening;
        // One row per receipt voucher: a receipt that settled several invoices is cancelled as a whole.
        const receipts = [...new Map((i.payments ?? []).map((p) => [p.journalEntryId, p])).values()];
        const settlements = [...receipts.map((p) => ({ key: p.id, kind: 'receipt' as const, id: p.journalEntryId, text: `Payment ${date(p.paidOn)} · ${label(p.method)}${p.reference ? ` · ${p.reference}` : ''}`, amount: p.amount, cancelled: p.cancelled, reason: p.cancelReason })), ...(i.creditNotes ?? []).map((cn) => ({ key: cn.id, kind: 'credit' as const, id: cn.id, text: `Credit note ${cn.creditNo} · ${date(cn.issueDate)} · ${cn.reason}`, amount: cn.amount, cancelled: cn.cancelled, reason: cn.cancelReason }))];
        const shareText = invoiceShareText(i);
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a>
              <Link to="/staff/accounting/invoices">Invoices</Link> / {i.invoiceNo}
            </div>
            <div className="acts noprint" data-a>
              {editable && can('invoices', 'edit') && <Btn icon="edit" disabled={locked} onClick={() => setModal('edit')}>{i.status === 'draft' ? 'Edit draft' : 'Edit invoice'}</Btn>}
              {i.status === 'draft' && can('invoices', 'edit') && <Btn kind="p" icon="right" busy={send.isPending} onClick={() => send.mutate(undefined)}>Send to client</Btn>}
              {i.status === 'sent' && can('invoices', 'edit') && <Btn kind="g" icon="money" onClick={() => setModal('pay')}>Record payment</Btn>}
              {i.status === 'sent' && can('invoices', 'edit') && <Btn icon="doc" onClick={() => setModal('credit')}>Credit note</Btn>}
              {editable && can('invoices', 'delete') && <Btn kind="d" icon="x" disabled={locked} onClick={() => setModal('void')}>Void</Btn>}
              <Btn icon="print" onClick={() => window.print()}>Download PDF / print</Btn>
              <ShareButton small={false} title={`Invoice ${i.invoiceNo}`} text={shareText} />
              {i.placementId && <Link className="btn s" to={`/staff/processing/${i.placementId}`}>Placement</Link>}
            </div>
            {i.status === 'sent' && i.clientPaidAt && (
              <div className="cvf-pos noprint" style={{ borderRadius: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }} data-a>
                <span style={{ flex: 1, minWidth: 220 }}>
                  <b>The client says this invoice is paid</b> · paid on {date(i.clientPaidOn ?? '')}
                  {i.clientPaidRef ? ` · ref ${i.clientPaidRef}` : ''} · reported {date(i.clientPaidAt.slice(0, 10))}. Check the account, then record the payment or mark it not received.
                </span>
                {can('invoices', 'edit') && (
                  <span className="acts">
                    <Btn kind="g" icon="money" onClick={() => setModal('pay')}>Record payment</Btn>
                    <Btn kind="d" icon="x" onClick={() => setModal('reject')}>Not received</Btn>
                  </span>
                )}
              </div>
            )}
            {editable && <LockNotice type="invoice" id={i.id} c={ctl.data} />}
            {i.isOpening && <div className="card pill noprint" style={{ borderRadius: 16 }} data-a>Opening balance brought in from before Careall. It is not income in this year's books. To correct it, void it and enter it again.</div>}
            <InvoiceView i={i} />
            {settlements.length > 0 && (
              <Card title="Payments and credit notes" className="noprint">
                <div className="tw fit">
                  <table>
                    <tbody>
                      {settlements.map((m) => (
                        <tr key={m.key}>
                          <td>{m.text}{m.cancelled && <span className="pill bd" style={{ marginLeft: 8 }}>Cancelled{m.reason ? `: ${m.reason}` : ''}</span>}</td>
                          <td className="r">{amt(m.amount)}</td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {!m.cancelled && can('invoices', 'delete') && <Btn small kind="ghost" icon="x" onClick={() => setUndo({ kind: m.kind, id: m.id, label: m.text })}>Cancel</Btn>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
            <Card title="Ledgers" className="noprint">
              <div className="kv">
                <span className="mut">Billed to</span><b>{i.receivableAccount ?? 'Accounts receivable (default)'}</b>
                {i.kind === 'placement' && (<><span className="mut">Fee income</span><b>{i.incomeAccount ?? 'Placement fee income (default)'}</b></>)}
              </div>
            </Card>
            {i.vouchers.length > 0 && (
              <Card title="Vouchers" className="noprint">
                <div className="toolbar">
                  {i.vouchers.map((v) => (
                    <Link key={v.id} className="chip" to={`/staff/accounting/vouchers/${v.id}`}>{v.entryNo} · {label(v.type)} · {date(v.date)}</Link>
                  ))}
                </div>
              </Card>
            )}
            <HistoryCard c={ctl.data} />
            {modal === 'pay' && <PayModal i={i} onClose={() => setModal('')} onDone={done} />}
            {modal === 'credit' && <CreditNoteModal i={i} onClose={() => setModal('')} onDone={done} />}
            {modal === 'reject' && <ReasonModal title={`Payment not received for ${i.invoiceNo}`} label="What to tell the client" action="Mark not received" busy={reject.isPending} onClose={() => setModal('')} onSubmit={(r) => reject.mutate(r)}><p className="mut">The client's payment report is cleared and they get a notification with your note. The invoice stays open.</p></ReasonModal>}
            {modal === 'void' && <ReasonModal title={`Void ${i.invoiceNo}`} action="Void invoice" busy={voidM.isPending} onClose={() => setModal('')} onSubmit={(r) => voidM.mutate(r)}><p className="mut">{i.status === 'sent' ? `A reversal voucher is posted${i.kind === 'placement' ? ' and the costs become billable again' : ''}.` : 'The draft is cancelled.'}</p></ReasonModal>}
            {modal === 'edit' && <InvoiceForm i={i} onClose={() => setModal('')} onDone={done} />}
            {undo && (
              <ReasonModal title={undo.kind === 'receipt' ? 'Cancel this receipt' : 'Cancel this credit note'} action={undo.kind === 'receipt' ? 'Cancel receipt' : 'Cancel credit note'} busy={cancel.isPending} onClose={() => setUndo(null)} onSubmit={(r) => cancel.mutate(r)}>
                <p className="mut">{undo.label}. A reversal voucher is posted on the original date (or today if that period is closed), and the invoice gets its balance back.{undo.kind === 'receipt' ? ' If this receipt paid other invoices too, they reopen as well.' : ''} The original stays on record, marked cancelled.</p>
              </ReasonModal>
            )}
          </div>
        );
      }}
    </Loading>
  );
}

const METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'telebirr', label: 'Telebirr' },
  { value: 'cbe_birr', label: 'CBE Birr' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
];
type CashBank = { id: string; name: string; cashBank: { kind: string } };
/** Cash goes into a cash book; everything else into a bank account. */
const booksFor = (all: CashBank[] | undefined, method: string) => (all ?? []).filter((a) => (method === 'cash' ? a.cashBank.kind === 'cash' : a.cashBank.kind === 'bank'));
const toC = (s: string) => (okMoney(s) ? Math.round(Number(s) * 100) : 0);

function PayModal({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const cb = useQ<CashBank[]>(['cash-bank'], '/accounting/cash-bank');
  // When the client reported the payment, start from their date and reference.
  const [v, setV] = useState({ paidOn: i.clientPaidOn ?? today(), method: 'bank_transfer', receivedIntoAccountId: '', reference: i.clientPaidRef ?? '', proofFileId: '', amount: String(Number(i.balance ?? i.total)) });
  const accounts = booksFor(cb.data, v.method);
  const cents = toC(v.amount);
  const max = toC(i.balance ?? i.total);
  const m = useM(() => post<{ entryNo: string }>(`/invoices/${i.id}/payment`, { ...v, amount: v.amount.trim(), reference: v.reference || null, proofFileId: v.proofFileId || null }), { ok: (r) => `Payment recorded. Receipt voucher ${r.entryNo} posted.`, invalidate: [['badges']], onDone });
  const ok = Boolean(v.receivedIntoAccountId) && cents > 0 && cents <= max;
  return (
    <Modal title={`Payment for ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Record {money(cents / 100)}</Btn>}>
      <p>Balance due: <b>{money(i.balance ?? i.total)}</b>. Enter less for a part payment.</p>
      <div className="fg">
        <Field label="Amount received *" hint={cents > max ? 'More than the balance' : undefined}><input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Paid on"><DateInput value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
        <Field label="Method">
          <Select value={v.method} onChange={(x) => setV({ ...v, method: x, receivedIntoAccountId: '' })} options={METHODS} />
        </Field>
        <Field label={v.method === 'cash' ? 'Cash account' : 'Bank account'}>
          <Select value={v.receivedIntoAccountId} onChange={(x) => setV({ ...v, receivedIntoAccountId: x })} options={accounts.map((a) => ({ value: a.id, label: a.name }))} placeholder="Choose" />
        </Field>
        <Field label="Reference"><input value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} /></Field>
      </div>
      <FileDrop kind="receipt" accept="image/*,application/pdf" label="Proof of payment" previewId={v.proofFileId || null} onUploaded={(id) => setV((x) => ({ ...x, proofFileId: id }))} />
    </Modal>
  );
}

type OpenInv = { id: string; invoiceNo: string; issueDate: string; dueDate: string; total: string; balance: string; organisationId: string | null; party: string };
type Adj = { accountId: string; amount: string; memo: string };

/** A credit note lowers what the client owes on this invoice; VAT is credited in the invoice's own proportion. */
function CreditNoteModal({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const L = useInvoiceLedgers();
  const firstLedger = i.lines.find((l) => l.kind !== 'tax' && l.accountId)?.accountId ?? '';
  const [v, setV] = useState({ issueDate: today(), amount: String(Number(i.balance ?? i.total)), reason: '', accountId: '' });
  const cents = toC(v.amount);
  const max = toC(i.balance ?? i.total);
  const vat = Number(i.total) > 0 ? Math.round((cents * Number(i.taxAmount)) / Number(i.total)) : 0;
  const m = useM(() => post<{ creditNo: string; entryNo: string }>(`/invoices/${i.id}/credit-notes`, { issueDate: v.issueDate, amount: v.amount.trim(), reason: v.reason.trim(), accountId: v.accountId || null }), { ok: (r) => `Credit note ${r.creditNo} issued (${r.entryNo})`, onDone });
  const ok = cents > 0 && cents <= max && Boolean(v.reason.trim());
  return (
    <Modal title={`Credit note on ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Issue credit note</Btn>}>
      <p>Balance due: <b>{money(i.balance ?? i.total)}</b>. The credit note lowers it; when it reaches zero the invoice is settled.</p>
      <div className="fg">
        <Field label="Amount (incl. VAT) *" hint={cents > max ? 'More than the balance' : vat > 0 ? `Includes ${amt(vat / 100)} VAT` : undefined}><input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Date"><DateInput value={v.issueDate} onChange={(e) => setV({ ...v, issueDate: e.target.value })} /></Field>
        <Field label="Income ledger" hint="Debited for the amount before VAT">
          <Select value={v.accountId} onChange={(x) => setV({ ...v, accountId: x })} options={L.income.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }))} placeholder={L.income.find((a) => a.id === firstLedger)?.name ?? 'Same as the invoice'} />
        </Field>
      </div>
      <Field label="Reason *"><input value={v.reason} maxLength={300} onChange={(e) => setV({ ...v, reason: e.target.value })} placeholder="e.g. Discount agreed, service not delivered" /></Field>
    </Modal>
  );
}

function SentWarning() {
  return (
    <div className="lock-note warn" style={{ marginBottom: 0 }}>
      <span>This invoice was already sent. Saving reverses its sales voucher and posts a new one with the changed amounts. The client sees the updated invoice.</span>
    </div>
  );
}

type Unbilled = { placementId: string; candidateId: string; organisationId: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string };
type PreviewCost = { id: string; category: string; amountUsd: string; incurredOn: string; reimbursable: boolean };
const okMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());
const toCents = (s: string) => (okMoney(s) ? Math.round(Number(s.trim()) * 100) : 0);

/**
 * The one invoice form (new and edit), used for every kind of sale. One total amount; the cost centres (medical, visa
 * processing, ticket…) are listed on the printed invoice as items, each with an optional amount or percentage that is
 * shown for information only and never added to the total. Candidate and client are
 * optional; a client is billed to its own ledger (created here in one click if it has none). Choosing a candidate who
 * is ready to bill sets the client and fills in the fee plus unbilled costs.
 */
function InvoiceForm({ i, presetCandidate, onClose, onDone }: { i?: InvoiceData; presetCandidate?: string; onClose: () => void; onDone: (id: string) => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const ready = useQ<Unbilled[]>(['unbilled'], '/invoices/unbilled');
  const setup = useQ<{ vatRate: string }>(['invoice-setup'], '/invoices/setup');
  const L = useInvoiceLedgers();
  const isPlacementEdit = i?.kind === 'placement';
  const oldLines = (i?.lines ?? []).filter((l) => l.kind !== 'tax');
  const [candidateId, setCandidateId] = useState(i?.candidateId ?? '');
  const [placementId, setPlacementId] = useState(i?.placementId ?? '');
  const [orgId, setOrgId] = useState(i?.organisationId ?? '');
  const [issueDate, setIssueDate] = useState(i?.issueDate ?? today());
  const [dueDate, setDueDate] = useState(i ? i.dueDate : '');
  const [applyTax, setApplyTax] = useState(i ? Number(i.taxAmount) > 0 : false);
  const [taxRate, setTaxRate] = useState(i && Number(i.taxAmount) > 0 ? String(Number(i.taxRate)) : '');
  const [notes, setNotes] = useState(i?.notes ?? '');
  const [billTo, setBillTo] = useState(i?.receivableAccountId ?? '');
  const [billToTouched, setBillToTouched] = useState(Boolean(i?.receivableAccountId));
  const [ccs, setCcs] = useState<CcShareRow[]>(() => {
    const old = oldLines.filter((l) => l.costCentreId).map((l) => shareRow(l.costCentreId, l.shownAmount, l.shownPercent));
    return old.length ? old : [blankShare()];
  });
  const [amount, setAmount] = useState(() => (oldLines.length ? oldLines.reduce((a, l) => a + Number(l.amount), 0).toFixed(2) : ''));
  // An older line without a cost centre keeps its wording.
  const oldDesc = oldLines.find((l) => !l.costCentreId)?.description ?? '';
  const [filled, setFilled] = useState('');
  const ccOpts = useCostCentres(ccs.map((r) => r.cc));
  const pickClient = (id: string) => {
    setOrgId(id);
    // A client is always billed to its own ledger.
    setBillTo(id ? L.forClient(id) : billToTouched ? billTo : '');
  };
  const orgName = (orgs.data ?? []).find((o) => o.id === orgId)?.name ?? '';
  const clientLedgers = orgId ? L.ofClient(orgId) : [];
  const newLedger = useM(() => post<{ id: string }>('/accounting/ledgers', { name: orgName, type: 'asset', groupName: 'Receivables', subtype: 'Sundry Debtors', organisationId: orgId }), {
    ok: `Ledger created for ${orgName}`,
    invalidate: [['ledgers']],
    onDone: (r) => setBillTo(r.id),
  });
  const pickCandidate = (id: string) => {
    setCandidateId(id);
    if (i) return; // an existing invoice keeps its kind
    const u = (ready.data ?? []).find((r) => r.candidateId === id);
    if (u) {
      setPlacementId(u.placementId);
      pickClient(u.organisationId);
      void get<{ placementFee: string; costs: PreviewCost[] }>(`/invoices/preview/${u.placementId}`).then((p) => {
        const costs = p.costs.filter((c) => c.reimbursable).reduce((a, c) => a + toCents(c.amountUsd), 0);
        const fee = toCents(p.placementFee);
        setAmount(((fee + costs) / 100).toFixed(2));
        setFilled(costs ? `Fee ${amt(fee / 100)} + unbilled costs ${amt(costs / 100)}` : 'Placement fee');
      });
    } else if (placementId) {
      setPlacementId('');
      setFilled('');
    }
  };
  // "Ready to bill" › Create invoice opens the form with that candidate chosen.
  useEffect(() => {
    if (presetCandidate && ready.data && !candidateId) pickCandidate(presetCandidate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetCandidate, ready.data]);
  const placed = Boolean(placementId);
  const billToName = L.billTo.find((o) => o.value === billTo)?.label ?? null;
  const ccName = (cc: string) => ccOpts.find((o) => o.value === cc)?.label.replace(/ \(off\)$/, '') ?? 'Services';
  const picked = ccs.filter((r, k) => r.cc && ccs.findIndex((x) => x.cc === r.cc) === k);
  const firstCc = picked[0]?.cc ?? '';
  // Each cost centre is one printed item; the whole amount sits on the first, so the books keep one total.
  // Its own amount or percentage is printed beside it for information and is not added to the total.
  const lines = picked.length
    ? picked.map((r, k) => ({ description: ccName(r.cc), accountId: null, quantity: '1', rate: k ? '0' : amount.trim(), costCentreId: r.cc, costId: null, ...shareValue(r) }))
    : [{ description: oldDesc || (placed || isPlacementEdit ? 'Placement fee' : 'Services'), accountId: null, quantity: '1', rate: amount.trim(), costCentreId: null, costId: null }];
  const body = {
    candidateId: candidateId || null,
    placementId: !i && placed ? placementId : null,
    organisationId: orgId || null,
    // Without a client the invoice is addressed to the bill-to ledger.
    customerName: orgId ? null : billToName,
    customerDetails: null,
    issueDate,
    dueDate: dueDate || null,
    applyTax,
    taxRate: applyTax && taxRate.trim() ? taxRate.trim() : null,
    costCentreId: firstCc || null,
    notes: notes.trim() || null,
    receivableAccountId: billTo || null,
    lines,
  };
  const m = useM<void, { id?: string; entryNo?: string | null }>(() => (i ? patch(`/invoices/${i.id}`, body) : post('/invoices/general', body)), {
    ok: (r) => (i ? (r.entryNo ? `Invoice updated. New sales voucher ${r.entryNo} posted.` : 'Invoice updated') : 'Draft invoice created'),
    invalidate: [['invoices'], ['unbilled']],
    onDone: (r) => onDone(i?.id ?? r.id!),
  });
  const cents = toCents(amount);
  const shownRate = taxRate.trim() || setup.data?.vatRate || '';
  const vat = applyTax ? Math.round((cents * Number(shownRate || 0)) / 100) : 0;
  const customerOk = orgId ? Boolean(billTo) : placed || isPlacementEdit || Boolean(billTo);
  const amountOk = cents > 0;
  const taxOk = !applyTax || !taxRate.trim() || /^\d{1,2}(\.\d{1,2})?$/.test(taxRate.trim());
  const ccOk = !sharesProblem(ccs);
  const candOpts = (cands.data?.items ?? []).map((c) => {
    const r = (ready.data ?? []).find((u) => u.candidateId === c.id);
    return { value: c.id, label: c.fullName, hint: r ? `${c.refNo} · ready to bill ${r.organisation}` : c.refNo };
  });
  return (
    <Modal
      wide
      title={i ? `Edit ${i.invoiceNo}` : 'New invoice'}
      onClose={onClose}
      footer={
        <>
          {!customerOk && <span className="pill bd">{orgId ? 'Choose or create the client\'s ledger' : 'Choose a client or a bill-to ledger'}</span>}
          <span className="inv-total">Total <b>{amt((cents + vat) / 100)}</b></span>
          <Btn kind="p" busy={m.isPending} disabled={!customerOk || !amountOk || !taxOk || !ccOk} onClick={() => m.mutate(undefined)}>{i ? 'Save' : 'Create draft invoice'}</Btn>
        </>
      }
    >
      <div className="inv-form">
        <div className="fg inv-r4">
          <Field label="Candidate (optional)">
            <Select value={candidateId} onChange={pickCandidate} disabled={isPlacementEdit} options={candOpts} placeholder="Not for a candidate" />
          </Field>
          <Field label="Client (optional)">
            <Select value={orgId} onChange={pickClient} disabled={placed || isPlacementEdit} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="No client" />
          </Field>
          <Field label="Issue date"><DateInput value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
          <Field label="Due date (optional)"><DateInput value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
        </div>
        <div className="fg inv-r3">
          <Field label="Bill to ledger *" hint={orgId && !clientLedgers.length && !L.loading ? `${orgName || 'This client'} has no ledger yet` : undefined}>
            {orgId && !clientLedgers.length && !L.loading ? (
              <Btn kind="s" icon="plus" busy={newLedger.isPending} disabled={!orgName} onClick={() => newLedger.mutate(undefined)}>Create ledger for client</Btn>
            ) : (
              <Select value={billTo} onChange={(x) => (setBillTo(x), setBillToTouched(true))} placeholder={orgId ? 'Choose the client\'s ledger' : 'Choose ledger'} options={orgId ? clientLedgers : L.billTo} />
            )}
          </Field>
          <Field label="Cost centres and amounts (optional)" hint="Amount or % of the amount before VAT. Shown on the invoice, not added to the total.">
            <CostCentreShares rows={ccs} onChange={setCcs} baseCents={cents} />
          </Field>
          <Field label="Amount *" hint={filled || undefined}>
            <input inputMode="decimal" placeholder="0.00" style={{ textAlign: 'right' }} value={amount} onChange={(e) => (setAmount(e.target.value), setFilled(''))} />
          </Field>
        </div>
        <div className="toolbar" style={{ gap: 10, alignItems: 'center' }}>
          <label className="check" style={{ margin: 0 }}>
            <input type="checkbox" checked={applyTax} onChange={(e) => setApplyTax(e.target.checked)} /> Add VAT
          </label>
          {applyTax && (
            <>
              <input className="inp" style={{ width: 90, height: 38, textAlign: 'right' }} inputMode="decimal" value={taxRate} placeholder={setup.data?.vatRate ?? '15'} onChange={(e) => setTaxRate(e.target.value)} aria-label="VAT rate %" />
              <span className="mut" style={{ fontSize: 13 }}>% {taxRate.trim() ? '' : "(client's rate, or the company default)"} · VAT {amt(vat / 100)}</span>
            </>
          )}
        </div>
        <Field label="Notes (optional)"><textarea className="inv-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="Shown on the invoice" /></Field>
        {i?.status === 'sent' && <SentWarning />}
      </div>
    </Modal>
  );
}

/**
 * A client balance from before Careall, entered as an unpaid invoice so it ages and can be paid like any other.
 * It is posted against Opening balance difference: no income and no VAT in this year's books.
 */
function OpeningModal({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const [v, setV] = useState({ organisationId: '', customerName: '', oldInvoiceNo: '', issueDate: '', dueDate: '', amount: '' });
  const ok = Boolean((v.organisationId || v.customerName.trim()) && v.issueDate && v.dueDate && v.dueDate >= v.issueDate && okMoney(v.amount) && Number(v.amount) > 0);
  const m = useM(
    () => post<{ id: string; invoiceNo: string }>('/invoices/opening', { organisationId: v.organisationId || null, customerName: v.organisationId ? null : v.customerName.trim(), oldInvoiceNo: v.oldInvoiceNo.trim() || null, issueDate: v.issueDate, dueDate: v.dueDate, amount: v.amount.trim() }),
    { ok: (r) => `Opening balance ${r.invoiceNo} added`, invalidate: [['invoices']], onDone: (r) => onDone(r.id) },
  );
  return (
    <Modal title="Opening balance" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Add opening balance</Btn>}>
      <p className="mut">For an unpaid invoice from before you started using Careall. It shows in receivables ageing and can be paid like any other invoice, but it is not counted as income this year.</p>
      <div className="fg">
        <Field label="Client">
          <Select value={v.organisationId} onChange={(x) => setV({ ...v, organisationId: x })} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="Not a client in Careall" />
        </Field>
        {!v.organisationId && <Field label="Customer name *"><input value={v.customerName} maxLength={160} onChange={(e) => setV({ ...v, customerName: e.target.value })} /></Field>}
        <Field label="Old invoice number"><input value={v.oldInvoiceNo} maxLength={40} onChange={(e) => setV({ ...v, oldInvoiceNo: e.target.value })} /></Field>
        <Field label="Amount still owed *"><input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Invoice date *"><DateInput value={v.issueDate} onChange={(e) => setV({ ...v, issueDate: e.target.value })} /></Field>
        <Field label="Due date *" error={v.dueDate && v.issueDate && v.dueDate < v.issueDate ? 'Before the invoice date' : undefined}><DateInput value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
