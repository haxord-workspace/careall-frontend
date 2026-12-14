import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { HistoryCard, LockNotice, useControls } from '../../components/controls';
import { FileDrop } from '../../components/files';
import { ShareButton } from '../../components/share';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, Paged, DateInput } from '../../components/ui';
import { get, patch, post } from '../../lib/api';
import { CostCentreSelect } from './costcentres';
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
  const list = useQ<InvRow[]>(['invoices'], tab === 'unbilled' ? null : '/invoices', { status: tab === 'all' ? undefined : tab, q: dq, kind: kind || undefined });
  const unbilled = useQ<Array<{ placementId: string; candidateId: string; status: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string; selectedAt: string }>>(['unbilled'], tab === 'unbilled' ? '/invoices/unbilled' : null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(tab);
  const [newOpen, setNewOpen] = useState<'' | 'new' | 'bulk' | 'receipt'>('');
  const [preset, setPreset] = useState('');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Invoices" sub="Candidate invoices (placement fee, costs Careall paid, and VAT) and other invoices such as office services. One receipt can settle several invoices, in part or in full.">
        {can('invoices', 'edit') && <Btn kind="g" icon="money" onClick={() => setNewOpen('receipt')}>Receive payment</Btn>}
        {can('invoices', 'create') && <Btn kind="s" icon="plus" onClick={() => setNewOpen('bulk')}>Multiple entry</Btn>}
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => (setPreset(''), setNewOpen('new'))}>New invoice</Btn>}
      </PageHead>
      {newOpen === 'bulk' && <BulkInvoiceModal onClose={() => setNewOpen('')} onDone={() => (setNewOpen(''), setSp({ status: 'draft' }), list.refetch(), unbilled.refetch())} />}
      {newOpen === 'receipt' && <ReceiptModal onClose={() => setNewOpen('')} onDone={() => (setNewOpen(''), list.refetch())} />}
      {newOpen === 'new' && <InvoiceForm presetCandidate={preset} onClose={() => setNewOpen('')} onDone={(id) => nav(`/staff/accounting/invoices/${id}`)} />}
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
              list.data!.length === 0 ? (
                <Empty icon="doc" title="No invoices" />
              ) : (
                <Paged items={list.data!} size={25}>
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
                </Paged>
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
  };
}

/** Draft invoices for several ready-to-bill candidates at once, each with its own placement fee. */
function BulkInvoiceModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const q = useQ<Array<{ placementId: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string }>>(['unbilled'], '/invoices/unbilled');
  const [fees, setFees] = useState<Record<string, string>>({});
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [all, setAll] = useState('');
  const [cc, setCc] = useState('');
  const rows = q.data ?? [];
  const okFee = (s: string | undefined) => /^\d+(\.\d{1,2})?$/.test((s ?? '').trim());
  const picked = rows.filter((r) => on[r.placementId]);
  const missing = picked.filter((r) => !okFee(fees[r.placementId]));
  const m = useM(() => post<{ created: number }>('/invoices/bulk', { items: picked.map((r) => ({ placementId: r.placementId, placementFee: fees[r.placementId].trim(), costCentreId: cc || null })) }), { ok: (r) => `${r.created} draft invoices created`, onDone });
  const applyAll = () => okFee(all) && setFees((f) => ({ ...f, ...Object.fromEntries(picked.map((r) => [r.placementId, all.trim()])) }));
  return (
    <Modal
      wide
      title="Multiple invoices"
      onClose={onClose}
      footer={
        <>
          {missing.length > 0 && <span className="pill bd">Enter the fee for {missing.length} selected</span>}
          <Btn kind="p" busy={m.isPending} disabled={!picked.length || missing.length > 0} onClick={() => m.mutate(undefined)}>Create {picked.length || ''} draft invoices</Btn>
        </>
      }
    >
      <p className="mut">Tick the candidates to bill and enter each placement fee. Unbilled costs are added to each invoice automatically. All drafts are created together; you can edit them before sending.</p>
      {q.isLoading ? (
        <p className="mut">Loading placements</p>
      ) : rows.length === 0 ? (
        <Empty icon="check" title="Every active placement is invoiced" />
      ) : (
        <>
          <div className="toolbar" style={{ gap: 8, marginBottom: 10 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}><input type="checkbox" checked={picked.length === rows.length} onChange={(e) => setOn(Object.fromEntries(rows.map((r) => [r.placementId, e.target.checked])))} /> Select all ({rows.length})</label>
            <div style={{ flex: 1 }} />
            <input className="inp" style={{ width: 130, textAlign: 'right' }} inputMode="decimal" placeholder="Fee for all" aria-label="Fee for all selected" value={all} onChange={(e) => setAll(e.target.value)} />
            <Btn small kind="s" disabled={!okFee(all) || !picked.length} onClick={applyAll}>Apply to selected</Btn>
            <CostCentreSelect style={{ width: 200 }} value={cc} onChange={setCc} label="Cost centre for all invoices" />
          </div>
          <div className="tw fit">
            <table>
              <thead><tr><th /><th>Candidate</th><th>Client</th><th className="r">Unbilled costs</th><th className="r">Placement fee</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.placementId}>
                    <td style={{ width: 36 }}><input type="checkbox" aria-label={`Bill ${r.candidateName}`} checked={Boolean(on[r.placementId])} onChange={(e) => setOn({ ...on, [r.placementId]: e.target.checked })} /></td>
                    <td><b>{r.candidateName}</b><div className="mut" style={{ fontSize: 12 }}>{r.candidateRef}</div></td>
                    <td>{r.organisation}</td>
                    <td className="r">{money(r.unbilledCosts)}</td>
                    <td className="r" style={{ width: 140 }}>
                      <input className="inp" style={{ width: 120, textAlign: 'right' }} inputMode="decimal" placeholder="0.00" aria-label={`Fee for ${r.candidateName}`} value={fees[r.placementId] ?? ''} onChange={(e) => (setFees({ ...fees, [r.placementId]: e.target.value }), e.target.value && setOn({ ...on, [r.placementId]: true }))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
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
  lines: Array<{ id: string; lineNo: number; kind: string; description: string; amount: string; costId: string | null; accountId?: string | null; accountName?: string | null; costCentreId?: string | null; costCentre?: string | null; itemId?: string | null; quantity?: string | null; rate?: string | null }>;
  organisation: { id?: string | null; name: string; shortName: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null; country?: string | null };
  partner: string | null;
  candidate: { refNo: string; fullName: string } | null;
  payment: null | { paidOn: string; method: string; reference: string | null; amount: string; account?: string };
  paidAmount: string;
  creditedAmount: string;
  balance: string;
  payments: Array<{ id: string; paidOn: string; method: string; reference: string | null; amount: string; account?: string; journalEntryId: string }>;
  creditNotes: Array<{ id: string; creditNo: string; issueDate: string; amount: string; taxAmount: string; reason: string; account?: string }>;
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
  const bank = L?.bank;
  const hasBank = Boolean(bank && (bank.account || bank.bank));
  return (
    <div className="inv inv-letter" data-a>
      <div className="lh-top">
        {c.logoUrl ? <img src={c.logoUrl} alt={c.name} className="lh-logo" /> : <span className="lh-mark">{c.name.slice(0, 1)}</span>}
        <span className="lh-name">{c.name}</span>
      </div>
      <div className="lh-body">
        <h2 className="lh-title">INVOICE</h2>
        <div className="lh-meta">
          <div>Date: <b>{date(i.issueDate)}</b></div>
          <div>Invoice No: <b>{i.invoiceNo}</b></div>
          <div className="mut">Due: {date(i.dueDate)}</div>
          <span className="noprint"><Pill s={i.displayStatus} /></span>
        </div>
        <div className="lh-to">
          <b>{i.organisation.name}</b>
          {i.organisation.country && <b>{i.organisation.country}</b>}
          {i.partner && <div>{i.partner}</div>}
          {i.customerDetails && <div style={{ whiteSpace: 'pre-line' }}>{i.customerDetails}</div>}
          <div className="mut">{[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone].filter(Boolean).join(' · ')}</div>
        </div>
        {L?.intro && <p>{L.intro}</p>}
        <table className="lh-table">
          <thead>
            <tr><th>No</th><th>Description</th>{i.candidate && <th>Candidate</th>}<th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount ({i.currency})</th></tr>
          </thead>
          <tbody>
            {lines.map((l, n) => (
              <tr key={l.id}>
                <td>{n + 1}</td>
                <td>{l.description}</td>
                {i.candidate && <td>{n === 0 ? <>{i.candidate.fullName} <span className="mut">{i.candidate.refNo}</span></> : ''}</td>}
                <td className="r">{l.quantity ? Number(l.quantity) : 1}</td>
                <td className="r">{amt(l.rate ?? l.amount)}</td>
                <td className="r">{amt(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="lh-sum">
          <tbody>
            {Number(i.taxAmount) > 0 && <tr><td>Subtotal</td><td className="r">{amt(i.subtotal)}</td></tr>}
            {Number(i.taxAmount) > 0 && <tr><td>VAT {Number(i.taxRate)}%</td><td className="r">{amt(i.taxAmount)}</td></tr>}
            <tr className="tot"><td>Total</td><td className="r">{money(i.total, i.currency)}</td></tr>
            {(i.creditNotes ?? []).map((cn) => (
              <tr key={cn.id}><td className="mut">Credit note {cn.creditNo} ({date(cn.issueDate)})</td><td className="r">-{amt(cn.amount)}</td></tr>
            ))}
            {(i.payments ?? []).map((p) => (
              <tr key={p.id}><td className="mut">Paid {date(p.paidOn)} by {label(p.method)}{p.reference ? ` (ref ${p.reference})` : ''}</td><td className="r">-{amt(p.amount)}</td></tr>
            ))}
            {Number(i.paidAmount ?? 0) + Number(i.creditedAmount ?? 0) > 0 && (
              <tr className="tot"><td>Balance due</td><td className="r">{money(i.balance, i.currency)}</td></tr>
            )}
          </tbody>
        </table>
        {i.notes && <p className="mut">{i.notes}</p>}
        {L?.closing && <p>{L.closing}</p>}
        {hasBank && bank && (
          <div className="lh-bank">
            <b>Bank Details</b>
            {bank.holder && <div>Account Holder Name: {bank.holder}</div>}
            {bank.bank && <div>Bank Name: {bank.bank}</div>}
            {bank.account && <div>Account Number: {bank.account}</div>}
            {bank.branch && <div>Branch Name: {bank.branch}</div>}
            {bank.swift && <div>SWIFT Code: {bank.swift}</div>}
            <div className="mut">Please quote {i.invoiceNo} with your transfer.</div>
          </div>
        )}
        <div className="lh-sign">
          <div>
            <div>Best regards,</div>
            {L?.signatory && <div>{L.signatory}</div>}
            {L?.signatoryTitle && <div className="mut">{L.signatoryTitle}</div>}
            <div>{c.name}</div>
          </div>
          {L?.seal && <img src={L.seal} alt="Company seal" className="lh-seal" />}
        </div>
      </div>
      {(c.website || c.email || c.phone || c.address) && (
        <div className="lh-foot">
          {(c.website || c.email) && <span>{c.website}<br />{c.email}</span>}
          {c.phone && <span>{c.phone.split(/\s*,\s*/).map((x) => <span key={x} style={{ display: 'block' }}>{x}</span>)}</span>}
          {c.address && <span>{c.address}</span>}
        </div>
      )}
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
    ...i.lines.filter((l) => l.kind !== 'tax').map((l) => `${l.description}${l.quantity && Number(l.quantity) !== 1 ? ` × ${Number(l.quantity)}` : ''}: ${amt(l.amount)}`),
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
  const reload = () => q.refetch();
  const ref = useEnter(q.data?.status);
  const send = useM(() => post<{ entryNo: string }>(`/invoices/${id}/send`), { ok: (r) => `Sent. Sales voucher ${r.entryNo} posted.`, onDone: reload });
  const voidM = useM((reason: string) => post(`/invoices/${id}/void`, { reason }), { ok: 'Invoice voided', onDone: () => (setModal(''), reload(), ctl.refetch()) });
  const reject = useM((reason: string) => post(`/invoices/${id}/client-report/reject`, { reason }), { ok: 'The client has been told the payment was not received', invalidate: [['badges']], onDone: () => (setModal(''), reload(), ctl.refetch()) });
  const ctl = useControls('invoice', id);
  const locked = Boolean(ctl.data?.lock.locked);
  const done = () => (setModal(''), reload(), ctl.refetch());
  return (
    <Loading q={q}>
      {() => {
        const i = q.data!;
        // Once money or a credit note is on it, an invoice is corrected with a credit note, not edited or voided.
        const settledSome = Number(i.paidAmount ?? 0) + Number(i.creditedAmount ?? 0) > 0;
        const editable = ['draft', 'sent'].includes(i.status) && !settledSome;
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
            <InvoiceView i={i} />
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

/**
 * One receipt for several invoices. Tick the invoices and how much of each is paid. Adjustments are what the client
 * did not send (withholding tax kept, bank charges, discount), each charged to its ledger.
 */
function ReceiptModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const [org, setOrg] = useState('');
  const open = useQ<OpenInv[]>(['open-invoices', org], '/invoices/open', { organisationId: org || undefined });
  const cb = useQ<CashBank[]>(['cash-bank'], '/accounting/cash-bank');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const adjLedgers = (ledgers.data ?? []).filter((l) => l.isActive && !l.cashBank && (l.type === 'expense' || l.type === 'asset' || l.type === 'liability'));
  const [v, setV] = useState({ paidOn: today(), method: 'bank_transfer', receivedIntoAccountId: '', reference: '', proofFileId: '' });
  const [pick, setPick] = useState<Record<string, string>>({});
  const [adj, setAdj] = useState<Adj[]>([]);
  const rows = open.data ?? [];
  const chosen = rows.filter((r) => pick[r.id] !== undefined);
  const settled = chosen.reduce((a, r) => a + toC(pick[r.id]), 0);
  const adjusted = adj.reduce((a, x) => a + toC(x.amount), 0);
  const received = settled - adjusted;
  const rowsOk = chosen.length > 0 && chosen.every((r) => toC(pick[r.id]) > 0 && toC(pick[r.id]) <= toC(r.balance));
  const adjOk = adj.every((x) => x.accountId && toC(x.amount) > 0);
  const ok = Boolean(v.receivedIntoAccountId) && rowsOk && adjOk && received > 0;
  const m = useM(
    () =>
      post<{ entryNo: string }>('/invoices/receipts', {
        ...v,
        reference: v.reference || null,
        proofFileId: v.proofFileId || null,
        allocations: chosen.map((r) => ({ invoiceId: r.id, amount: pick[r.id].trim() })),
        adjustments: adj.map((x) => ({ accountId: x.accountId, amount: x.amount.trim(), memo: x.memo.trim() || null })),
      }),
    { ok: (r) => `Receipt ${r.entryNo} posted`, invalidate: [['invoices'], ['open-invoices'], ['badges']], onDone },
  );
  const toggle = (r: OpenInv) => setPick((p) => {
    const n = { ...p };
    if (n[r.id] !== undefined) delete n[r.id];
    else n[r.id] = String(Number(r.balance));
    return n;
  });
  return (
    <Modal wide title="Receive payment" onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Record {money(received / 100)}</Btn>}>
      <div className="fg">
        <Field label="Client (optional)" hint="Shows only that client's open invoices"><Select value={org} onChange={(x) => (setOrg(x), setPick({}))} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="All clients" /></Field>
        <Field label="Received on"><DateInput value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
        <Field label="Method"><Select value={v.method} onChange={(x) => setV({ ...v, method: x, receivedIntoAccountId: '' })} options={METHODS} /></Field>
        <Field label={v.method === 'cash' ? 'Cash account *' : 'Bank account *'}><Select value={v.receivedIntoAccountId} onChange={(x) => setV({ ...v, receivedIntoAccountId: x })} options={booksFor(cb.data, v.method).map((a) => ({ value: a.id, label: a.name }))} placeholder="Choose" /></Field>
        <Field label="Reference"><input value={v.reference} maxLength={120} onChange={(e) => setV({ ...v, reference: e.target.value })} placeholder="Transfer or cheque no." /></Field>
      </div>
      <h4 style={{ margin: '16px 0 8px' }}>Invoices</h4>
      <Loading q={open}>
        {() =>
          rows.length === 0 ? (
            <Empty icon="check" title="No open invoices" />
          ) : (
            <div className="tw" style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table>
                <thead><tr><th /><th>Invoice</th><th>Client</th><th>Due</th><th className="r">Balance</th><th className="r">Paying</th></tr></thead>
                <tbody>
                  {rows.map((r) => {
                    const on = pick[r.id] !== undefined;
                    return (
                      <tr key={r.id}>
                        <td><input type="checkbox" checked={on} onChange={() => toggle(r)} aria-label={`Pay ${r.invoiceNo}`} /></td>
                        <td><b>{r.invoiceNo}</b></td>
                        <td>{r.party}</td>
                        <td>{date(r.dueDate)}</td>
                        <td className="r">{money(r.balance)}</td>
                        <td className="r" style={{ width: 130 }}>
                          {on && <input className="inp" style={{ textAlign: 'right', width: 110 }} inputMode="decimal" value={pick[r.id]} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })} aria-label={`${r.invoiceNo} amount`} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </Loading>
      <h4 style={{ margin: '16px 0 8px' }}>Adjustments (optional)</h4>
      <p className="mut" style={{ fontSize: 13, marginTop: 0 }}>Withholding tax the client kept, bank charges or a discount. These are charged to their ledger and the rest goes to the bank.</p>
      {adj.map((x, n) => (
        <div key={n} className="toolbar" style={{ gap: 8, marginBottom: 6, flexWrap: 'nowrap' }}>
          <Select className="inp" style={{ flex: 2, minWidth: 0 }} value={x.accountId} onChange={(id) => setAdj(adj.map((y, j) => (j === n ? { ...y, accountId: id } : y)))} options={adjLedgers.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}`, hint: l.groupName }))} placeholder="Ledger" aria-label={`Adjustment ${n + 1} ledger`} />
          <input className="inp" style={{ flex: 1.4, minWidth: 0 }} value={x.memo} maxLength={200} placeholder="Note" onChange={(e) => setAdj(adj.map((y, j) => (j === n ? { ...y, memo: e.target.value } : y)))} aria-label={`Adjustment ${n + 1} note`} />
          <input className="inp" style={{ width: 100, textAlign: 'right' }} inputMode="decimal" value={x.amount} placeholder="0.00" onChange={(e) => setAdj(adj.map((y, j) => (j === n ? { ...y, amount: e.target.value } : y)))} aria-label={`Adjustment ${n + 1} amount`} />
          <Btn small kind="ghost" icon="trash" aria-label={`Remove adjustment ${n + 1}`} onClick={() => setAdj(adj.filter((_, j) => j !== n))} />
        </div>
      ))}
      <div className="toolbar"><Btn small kind="s" icon="plus" disabled={adj.length >= 20} onClick={() => setAdj([...adj, { accountId: '', amount: '', memo: '' }])}>Adjustment</Btn></div>
      <div className="kv" style={{ marginTop: 14 }}>
        <span className="mut">Invoices settled</span><b>{amt(settled / 100)}</b>
        {adjusted > 0 && (<><span className="mut">Less adjustments</span><b>-{amt(adjusted / 100)}</b></>)}
        <span className="mut">Received in {v.method === 'cash' ? 'cash' : 'bank'}</span><b>{money(received / 100)}</b>
      </div>
      <FileDrop kind="receipt" accept="image/*,application/pdf" label="Proof of payment" previewId={v.proofFileId || null} onUploaded={(id) => setV((x) => ({ ...x, proofFileId: id }))} />
    </Modal>
  );
}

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

/** A line is an item × quantity × rate. Lines for a candidate's unbilled cost keep the cost's own text and ledger instead. */
type ILine = { itemId: string; qty: string; rate: string; costId: string | null; text: string; accountId: string };
export type InvoiceItem = { id: string; name: string; incomeAccountId: string; defaultRate: string | null; isActive: boolean; ledgerCode: string; ledgerName: string };
type Unbilled = { placementId: string; candidateId: string; organisationId: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string };
type PreviewCost = { id: string; category: string; amountUsd: string; incurredOn: string; reimbursable: boolean };
const okMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());
const okQty = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim()) && Number(s) > 0;
const blankILine = (): ILine => ({ itemId: '', qty: '1', rate: '', costId: null, text: '', accountId: '' });
/** Line amount in cents, rounded like the server (half up). */
const lineCents = (l: ILine) => (okMoney(l.rate) && okQty(l.qty) ? Math.round(Math.round(Number(l.rate) * 100) * Number(l.qty)) : 0);

/**
 * The one invoice form (new and edit). Candidate and client are optional. Choosing a candidate who is ready to bill
 * makes it that placement's invoice: the client is set and the fee line and unbilled costs are filled in.
 * Each line is an item (which knows its income ledger) × quantity × rate. One cost centre covers the whole invoice.
 */
function InvoiceForm({ i, presetCandidate, onClose, onDone }: { i?: InvoiceData; presetCandidate?: string; onClose: () => void; onDone: (id: string) => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const cands = useQ<{ items: Array<{ id: string; fullName: string; refNo: string }> }>(['candidates', 'all'], '/candidates', { limit: 200 });
  const ready = useQ<Unbilled[]>(['unbilled'], '/invoices/unbilled');
  const setup = useQ<{ items: InvoiceItem[]; vatRate: string }>(['invoice-setup'], '/invoices/setup');
  const items = setup.data?.items ?? [];
  const L = useInvoiceLedgers();
  const income = L.income;
  const feeLedger = income.find((l) => l.code === '4000')?.id ?? '';
  const recovLedger = income.find((l) => l.code === '4100')?.id ?? feeLedger;
  const feeItem = items.find((x) => x.incomeAccountId === feeLedger) ?? items[0];
  const isPlacementEdit = i?.kind === 'placement';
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
  const [cc, setCc] = useState(() => i?.lines.find((l) => l.costCentreId)?.costCentreId ?? '');
  const [lines, setLines] = useState<ILine[]>(() =>
    i
      ? i.lines
          .filter((l) => l.kind !== 'tax')
          .map((l) => ({ itemId: l.itemId ?? '', qty: l.quantity ? String(Number(l.quantity)) : '1', rate: l.rate ?? l.amount, costId: l.costId, text: l.itemId ? '' : l.description, accountId: l.itemId ? '' : (l.accountId ?? '') }))
      : [blankILine()],
  );
  const [spare, setSpare] = useState<PreviewCost[]>([]);
  // Unbilled costs of the placement that are not on the invoice yet, to add with one click.
  const costLine = (c: PreviewCost): ILine => ({ itemId: '', qty: '1', rate: c.amountUsd, costId: c.id, text: c.incurredOn ? `${c.category} (${c.incurredOn})` : c.category, accountId: recovLedger });
  const loadSpare = (pid: string, fill: boolean) =>
    get<{ placementFee: string; costs: PreviewCost[] }>(`/invoices/preview/${pid}`).then((p) => {
      if (fill) {
        const fee = Number(p.placementFee) > 0 ? p.placementFee : '';
        setLines([{ ...blankILine(), itemId: feeItem?.id ?? '', rate: fee }, ...p.costs.filter((c) => c.reimbursable).map(costLine)]);
        setSpare(p.costs.filter((c) => !c.reimbursable));
      } else setSpare(p.costs);
    });
  useEffect(() => {
    if (isPlacementEdit && i?.placementId) void loadSpare(i.placementId, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Older lines saved without an item keep their own text and ledger; give a ledger to any that had none.
  useEffect(() => {
    if (!feeLedger || !i) return;
    setLines((ls) => ls.map((l) => (l.itemId || l.accountId ? l : { ...l, accountId: l.costId ? recovLedger : (i?.incomeAccountId ?? feeLedger) })));
  }, [feeLedger, recovLedger, i?.incomeAccountId]);
  const pickClient = (id: string) => {
    setOrgId(id);
    if (!billToTouched) setBillTo(id ? L.forClient(id) : '');
  };
  const pickCandidate = (id: string) => {
    setCandidateId(id);
    if (i) return; // an existing invoice keeps its kind
    const u = (ready.data ?? []).find((r) => r.candidateId === id);
    if (u) {
      setPlacementId(u.placementId);
      pickClient(u.organisationId);
      void loadSpare(u.placementId, true);
    } else if (placementId) {
      setPlacementId('');
      setSpare([]);
      setLines((ls) => {
        const kept = ls.filter((l) => !l.costId);
        return kept.length ? kept : [blankILine()];
      });
    }
  };
  // "Ready to bill" › Create invoice opens the form with that candidate chosen.
  useEffect(() => {
    if (presetCandidate && ready.data && feeLedger && setup.data && !candidateId) pickCandidate(presetCandidate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetCandidate, ready.data, feeLedger, setup.data]);
  const setLine = (n: number, p: Partial<ILine>) => setLines(lines.map((x, j) => (j === n ? { ...x, ...p } : x)));
  const pickItem = (n: number, id: string) => {
    const it = items.find((x) => x.id === id);
    setLine(n, { itemId: id, ...(it?.defaultRate && !lines[n].rate ? { rate: String(Number(it.defaultRate)) } : {}) });
  };
  const placed = Boolean(placementId);
  const billToName = L.billTo.find((o) => o.value === billTo)?.label ?? null;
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
    costCentreId: cc || null,
    notes: notes.trim() || null,
    receivableAccountId: billTo || null,
    lines: lines.map((l) =>
      l.itemId
        ? { itemId: l.itemId, quantity: l.qty.trim(), rate: l.rate.trim(), costCentreId: cc || null, costId: l.costId }
        : { description: l.text, accountId: l.accountId, quantity: l.qty.trim(), rate: l.rate.trim(), costCentreId: cc || null, costId: l.costId },
    ),
  };
  const m = useM<void, { id?: string; entryNo?: string | null }>(() => (i ? patch(`/invoices/${i.id}`, body) : post('/invoices/general', body)), {
    ok: (r) => (i ? (r.entryNo ? `Invoice updated. New sales voucher ${r.entryNo} posted.` : 'Invoice updated') : 'Draft invoice created'),
    invalidate: [['invoices'], ['unbilled']],
    onDone: (r) => onDone(i?.id ?? r.id!),
  });
  const subtotal = lines.reduce((a, l) => a + lineCents(l), 0) / 100;
  const shownRate = taxRate.trim() || setup.data?.vatRate || '';
  const customerOk = placed || isPlacementEdit || Boolean(orgId) || Boolean(billTo);
  const linesOk = lines.length > 0 && lines.every((l) => (l.itemId || (l.text && l.accountId)) && okQty(l.qty) && okMoney(l.rate) && lineCents(l) > 0);
  const taxOk = !applyTax || !taxRate.trim() || /^\d{1,2}(\.\d{1,2})?$/.test(taxRate.trim());
  const candOpts = (cands.data?.items ?? []).map((c) => {
    const r = (ready.data ?? []).find((u) => u.candidateId === c.id);
    return { value: c.id, label: c.fullName, hint: r ? `${c.refNo} · ready to bill ${r.organisation}` : c.refNo };
  });
  const itemOpts = items.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name, hint: x.ledgerName }));
  return (
    <Modal
      wide
      title={i ? `Edit ${i.invoiceNo}` : 'New invoice'}
      onClose={onClose}
      footer={
        <>
          {!customerOk && <span className="pill bd">Choose a client or a bill-to ledger</span>}
          <Btn kind="p" busy={m.isPending} disabled={!customerOk || !linesOk || !taxOk} onClick={() => m.mutate(undefined)}>{i ? 'Save' : 'Create draft invoice'}</Btn>
        </>
      }
    >
      <div className="fg">
        <Field label="Candidate (optional)" hint={placed ? 'Ready to bill: fee and unbilled costs are filled in below' : 'Tags the invoice and its voucher to this candidate'}>
          <Select value={candidateId} onChange={pickCandidate} disabled={isPlacementEdit} options={candOpts} placeholder="Not for a candidate" />
        </Field>
        <Field label="Client (optional)" hint={placed || isPlacementEdit ? "The candidate's client" : undefined}>
          <Select value={orgId} onChange={pickClient} disabled={placed || isPlacementEdit} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="No client" />
        </Field>
        <Field label={orgId || placed ? 'Bill to ledger' : 'Bill to ledger *'} hint="Charged here and cleared when paid">
          <Select value={billTo} onChange={(x) => (setBillTo(x), setBillToTouched(true))} placeholder={orgId || placed || isPlacementEdit ? 'Accounts receivable (default)' : 'Choose ledger'} options={L.billTo} />
        </Field>
        <Field label="Cost centre (optional)">
          <CostCentreSelect value={cc} onChange={setCc} />
        </Field>
        <Field label="Issue date"><DateInput value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
        <Field label="Due date (optional)" hint="Empty uses the payment terms"><DateInput value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
      </div>
      <h4 style={{ margin: '16px 0 8px' }}>Items</h4>
      {items.length === 0 && !setup.isLoading && <p className="mut">Add invoice items first (Invoices › Items).</p>}
      <div className="inv-lines">
        <div className="inv-line inv-lh"><span>Item</span><span className="r">Qty</span><span className="r">Rate</span><span className="r">Amount</span><span /></div>
        {lines.map((l, n) => (
          <div key={n} className="inv-line">
            <div className="inv-desc">
              {l.itemId || !l.text ? (
                <Select className="inp" value={l.itemId} onChange={(v) => pickItem(n, v)} aria-label={`Line ${n + 1} item`} placeholder="Choose item" options={itemOpts} />
              ) : (
                <span className="inp" style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }} title={l.text}>{l.text}</span>
              )}
              {l.costId && <span className="pill mu">Unbilled cost</span>}
            </div>
            <input className="inp" style={{ textAlign: 'right' }} inputMode="decimal" value={l.qty} disabled={Boolean(l.costId)} onChange={(e) => setLine(n, { qty: e.target.value })} aria-label={`Line ${n + 1} quantity`} />
            <input className="inp" style={{ textAlign: 'right' }} inputMode="decimal" placeholder="0.00" value={l.rate} onChange={(e) => setLine(n, { rate: e.target.value })} aria-label={`Line ${n + 1} rate`} />
            <span className="r" style={{ fontVariantNumeric: 'tabular-nums' }}>{amt(lineCents(l) / 100)}</span>
            {lines.length > 1 ? (
              <Btn small kind="ghost" icon="trash" aria-label={`Remove line ${n + 1}`} onClick={() => (l.costId && setSpare((s) => [...s, { id: l.costId!, category: l.text, amountUsd: l.rate, incurredOn: '', reimbursable: true }]), setLines(lines.filter((_, j) => j !== n)))} />
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
      <div className="toolbar" style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <Btn small kind="s" icon="plus" disabled={lines.length >= 200} onClick={() => setLines([...lines, blankILine()])}>Item</Btn>
        <span>Subtotal <b>{amt(subtotal)}</b></span>
      </div>
      {spare.length > 0 && (
        <div className="toolbar" style={{ gap: 6, marginTop: 10 }}>
          <span className="mut" style={{ fontSize: 13 }}>Other unbilled costs:</span>
          {spare.map((c) => (
            <button key={c.id} type="button" className="chip" onClick={() => (setLines([...lines, costLine(c)]), setSpare(spare.filter((x) => x.id !== c.id)))}>
              + {c.category} · {money(c.amountUsd)}
            </button>
          ))}
        </div>
      )}
      <div className="toolbar" style={{ gap: 10, marginTop: 12, alignItems: 'center' }}>
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={applyTax} onChange={(e) => setApplyTax(e.target.checked)} /> Add VAT
        </label>
        {applyTax && (
          <>
            <input className="inp" style={{ width: 90, textAlign: 'right' }} inputMode="decimal" value={taxRate} placeholder={setup.data?.vatRate ?? '15'} onChange={(e) => setTaxRate(e.target.value)} aria-label="VAT rate %" />
            <span className="mut" style={{ fontSize: 13 }}>% {taxRate.trim() ? '' : "(client's rate, or the company default)"} · about {amt((subtotal * Number(shownRate || 0)) / 100)}</span>
          </>
        )}
      </div>
      <Field label="Notes (optional)"><textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} /></Field>
      {i?.status === 'sent' && <SentWarning />}
    </Modal>
  );
}
