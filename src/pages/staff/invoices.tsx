import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { HistoryCard, LockNotice, useControls } from '../../components/controls';
import { FileDrop } from '../../components/files';
import { ShareButton } from '../../components/share';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, Paged, DateInput } from '../../components/ui';
import { patch, post } from '../../lib/api';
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
  const unbilled = useQ<Array<{ placementId: string; status: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string; selectedAt: string }>>(['unbilled'], tab === 'unbilled' ? '/invoices/unbilled' : null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(tab);
  const create = useM((v: NewPlacementInvoice) => post<{ id: string }>('/invoices', v), { ok: 'Draft invoice created', onDone: (r) => nav(`/staff/accounting/invoices/${r.id}`) });
  const [newOpen, setNewOpen] = useState<'' | 'choose' | 'placement' | 'general' | 'bulk'>('');
  const [preset, setPreset] = useState('');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Invoices" sub="Candidate invoices (placement fee, costs Careall paid, and tax) and other invoices such as office services. Payments are recorded in full.">
        {can('invoices', 'create') && <Btn kind="s" icon="plus" onClick={() => setNewOpen('bulk')}>Multiple entry</Btn>}
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => (setPreset(''), setNewOpen('choose'))}>New invoice</Btn>}
      </PageHead>
      {newOpen === 'choose' && (
        <Modal title="New invoice" onClose={() => setNewOpen('')}>
          <div className="share-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <button type="button" className="share-opt" style={{ flexDirection: 'column', padding: 16, minHeight: 110 }} onClick={() => setNewOpen('placement')}>
              <b>Candidate invoice</b>
              <span className="mut" style={{ fontWeight: 500, fontSize: 13 }}>Placement fee and the costs paid for one candidate</span>
            </button>
            <button type="button" className="share-opt" style={{ flexDirection: 'column', padding: 16, minHeight: 110 }} onClick={() => setNewOpen('general')}>
              <b>Other invoice</b>
              <span className="mut" style={{ fontWeight: 500, fontSize: 13 }}>Office services or anything not tied to a candidate</span>
            </button>
            <button type="button" className="share-opt" style={{ flexDirection: 'column', padding: 16, minHeight: 110 }} onClick={() => setNewOpen('bulk')}>
              <b>Multiple invoices</b>
              <span className="mut" style={{ fontWeight: 500, fontSize: 13 }}>Bill several ready-to-bill candidates at once</span>
            </button>
          </div>
        </Modal>
      )}
      {newOpen === 'placement' && <NewInvoiceModal initialId={preset} onClose={() => setNewOpen('')} onPick={(v) => create.mutate(v)} busy={create.isPending} />}
      {newOpen === 'bulk' && <BulkInvoiceModal onClose={() => setNewOpen('')} onDone={() => (setNewOpen(''), setSp({ status: 'draft' }), list.refetch(), unbilled.refetch())} />}
      {newOpen === 'general' && <GeneralInvoiceModal onClose={() => setNewOpen('')} onDone={(id) => nav(`/staff/accounting/invoices/${id}`)} />}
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
                              <td>{can('invoices', 'create') && <Btn small kind="p" onClick={() => (setPreset(u.placementId), setNewOpen('placement'))}>Create invoice</Btn>}</td>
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
                          <tr><th>Invoice</th><th>Candidate</th><th>Client</th><th>Issued</th><th>Due</th><th>Status</th><th className="r">Total</th></tr>
                        </thead>
                        <tbody>
                          {rows.map((i) => (
                            <tr key={i.id} className="cl" onClick={() => nav(`/staff/accounting/invoices/${i.id}`)}>
                              <td><b>{i.invoiceNo}</b></td>
                              <td>{i.kind === 'general' ? <span className="pill mu">Other</span> : <>{i.candidateName} <span className="mut">{i.candidateRef}</span></>}</td>
                              <td>{i.organisation}{i.partner ? ` · ${i.partner}` : ''}</td>
                              <td>{date(i.issueDate)}</td>
                              <td>{date(i.dueDate)}</td>
                              <td>
                                <Pill s={i.status} />
                                {i.clientReportedPaidAt && <span className="pill ok" style={{ marginLeft: 6 }}>Client says paid</span>}
                              </td>
                              <td className="r"><b>{money(i.total)}</b></td>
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

type NewPlacementInvoice = { placementId: string; placementFee: string; receivableAccountId: string | null; incomeAccountId: string | null };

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

/** Bill-to and (for candidate invoices) fee income ledger pickers. Empty means the default ledger. */
function InvoiceLedgerFields({ billTo, onBillTo, income, onIncome }: { billTo: string; onBillTo: (v: string) => void; income?: string; onIncome?: (v: string) => void }) {
  const L = useInvoiceLedgers();
  return (
    <>
      <Field label="Bill to ledger" hint="The ledger this invoice is charged to and cleared from when paid">
        <Select value={billTo} onChange={onBillTo} placeholder="Accounts receivable (default)" options={L.billTo} />
      </Field>
      {onIncome && (
        <Field label="Fee income ledger" hint="Where the placement fee is booked">
          <Select value={income ?? ''} onChange={onIncome} placeholder="Placement fee income (default)" options={L.income.map(ledgerOpt)} />
        </Field>
      )}
    </>
  );
}

/** Draft invoices for several ready-to-bill candidates at once, each with its own placement fee. */
function BulkInvoiceModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const q = useQ<Array<{ placementId: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string }>>(['unbilled'], '/invoices/unbilled');
  const [fees, setFees] = useState<Record<string, string>>({});
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [all, setAll] = useState('');
  const rows = q.data ?? [];
  const okFee = (s: string | undefined) => /^\d+(\.\d{1,2})?$/.test((s ?? '').trim());
  const picked = rows.filter((r) => on[r.placementId]);
  const missing = picked.filter((r) => !okFee(fees[r.placementId]));
  const m = useM(() => post<{ created: number }>('/invoices/bulk', { items: picked.map((r) => ({ placementId: r.placementId, placementFee: fees[r.placementId].trim() })) }), { ok: (r) => `${r.created} draft invoices created`, onDone });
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

function NewInvoiceModal({ initialId, onClose, onPick, busy }: { initialId: string; onClose: () => void; onPick: (v: NewPlacementInvoice) => void; busy: boolean }) {
  const q = useQ<Array<{ placementId: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string }>>(['unbilled'], '/invoices/unbilled');
  const [id, setId] = useState(initialId);
  const [fee, setFee] = useState('');
  const [billTo, setBillTo] = useState('');
  const [income, setIncome] = useState('');
  const rows = q.data ?? [];
  const feeOk = /^\d+(\.\d{1,2})?$/.test(fee.trim());
  return (
    <Modal title="New invoice" onClose={onClose} footer={<Btn kind="p" busy={busy} disabled={!id || !feeOk} onClick={() => onPick({ placementId: id, placementFee: fee.trim(), receivableAccountId: billTo || null, incomeAccountId: income || null })}>Create draft invoice</Btn>}>
      <p className="mut">Choose the candidate to bill and enter the placement fee for this candidate. Unbilled costs are added automatically; you can edit the draft before sending.</p>
      <Field label="Placement fee (USD)" hint="Set per candidate">
        <input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="1000.00" />
      </Field>
      {q.isLoading ? (
        <p className="mut">Loading placements</p>
      ) : rows.length === 0 ? (
        <p className="mut">Every active placement already has an invoice.</p>
      ) : (
        <Field label="Placement">
          <Select value={id} onChange={setId} placeholder="Choose candidate" options={rows.map((r) => ({ value: r.placementId, label: `${r.candidateName} · ${r.candidateRef} · ${r.organisation} · costs ${money(r.unbilledCosts)}` }))} />
        </Field>
      )}
      <InvoiceLedgerFields billTo={billTo} onBillTo={setBillTo} income={income} onIncome={setIncome} />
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
  lines: Array<{ id: string; lineNo: number; kind: string; description: string; amount: string; costId: string | null; accountId?: string | null; accountName?: string | null }>;
  organisation: { id?: string | null; name: string; shortName: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null };
  partner: string | null;
  candidate: { refNo: string; fullName: string } | null;
  payment: null | { paidOn: string; method: string; reference: string | null; amount: string; account?: string };
  company: { name: string; address: string };
  vouchers: Array<{ id: string; entryNo: string; type: string; date: string }>;
  /** The client's report that they have paid outside the app (open until staff decide). */
  clientPaidAt?: string | null;
  clientPaidOn?: string | null;
  clientPaidRef?: string | null;
}

/** The printable invoice. Same layout for staff and clients. */
export function InvoiceView({ i }: { i: InvoiceData }) {
  return (
    <div className="inv" data-a>
      <div className="ih">
        <div>
          <div className="brand" style={{ padding: 0, color: 'var(--ink)' }}>
            <span className="logo">C</span>
            <span>
              {i.company.name}
              <small style={{ color: 'var(--mut)' }}>{i.company.address}</small>
            </span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <h2 style={{ fontSize: 26, fontWeight: 800, color: 'var(--p1)' }}>INVOICE</h2>
          <b>{i.invoiceNo}</b>
          <div className="mut">Issued {date(i.issueDate)} · Due {date(i.dueDate)}</div>
          <Pill s={i.displayStatus} />
        </div>
      </div>
      <div className="g2" style={{ marginTop: 18 }}>
        <div>
          <div className="mut" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>Bill to</div>
          <b>{i.organisation.name}</b>
          {i.partner && <div>{i.partner}</div>}
          {i.customerDetails && <div style={{ whiteSpace: 'pre-line' }}>{i.customerDetails}</div>}
          <div className="mut">{[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone].filter(Boolean).join(' · ')}</div>
        </div>
        {i.candidate && (
          <div>
            <div className="mut" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>Candidate</div>
            <b>{i.candidate.fullName}</b>
            <div className="mut">{i.candidate.refNo}</div>
          </div>
        )}
      </div>
      <div className="tw" style={{ marginTop: 18 }}>
        <table>
          <thead>
            <tr><th>#</th><th>Description</th><th className="r">Amount ({i.currency})</th></tr>
          </thead>
          <tbody>
            {i.lines.filter((l) => l.kind !== 'tax').map((l) => (
              <tr key={l.id}><td>{l.lineNo}</td><td>{l.description}</td><td className="r">{amt(l.amount)}</td></tr>
            ))}
            <tr><td /><td className="r mut">Subtotal</td><td className="r">{amt(i.subtotal)}</td></tr>
            <tr><td /><td className="r mut">Tax {i.taxRate}%</td><td className="r">{amt(i.taxAmount)}</td></tr>
            <tr className="tot"><td /><td className="r">Total</td><td className="r">{money(i.total, i.currency)}</td></tr>
          </tbody>
        </table>
      </div>
      {i.payment && (
        <p style={{ marginTop: 14 }} className="pill ok">
          Paid in full on {date(i.payment.paidOn)} by {label(i.payment.method)} {i.payment.reference ? `(ref ${i.payment.reference})` : ''}
        </p>
      )}
      {i.notes && <p className="mut" style={{ marginTop: 14 }}>{i.notes}</p>}
      <p className="mut" style={{ marginTop: 18, fontSize: 12, textAlign: 'center' }}>Payment in full only. Please quote {i.invoiceNo} with your transfer.</p>
    </div>
  );
}

export function InvoiceDetail() {
  const { id } = useParams();
  const q = useQ<InvoiceData>(['invoice', id], `/invoices/${id}`);
  const { can } = useAuth();
  const [modal, setModal] = useState<'' | 'pay' | 'void' | 'edit' | 'reject'>('');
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
        const editable = ['draft', 'sent'].includes(i.status);
        const shareText = [
          `Invoice ${i.invoiceNo}`,
          `Bill to: ${i.organisation.name}`,
          i.candidate ? `Candidate: ${i.candidate.fullName} (${i.candidate.refNo})` : null,
          `Issued: ${date(i.issueDate)} · Due: ${date(i.dueDate)}`,
          '',
          ...i.lines.filter((l) => l.kind !== 'tax').map((l) => `${l.description}: ${amt(l.amount)}`),
          `Tax ${i.taxRate}%: ${amt(i.taxAmount)}`,
          `Total: ${money(i.total, i.currency)}`,
          `Status: ${label(i.displayStatus)}`,
          '',
          `Please quote ${i.invoiceNo} with your payment.`,
          i.company.name,
        ].filter((x) => x !== null).join('\n');
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a>
              <Link to="/staff/accounting/invoices">Invoices</Link> / {i.invoiceNo}
            </div>
            <div className="acts noprint" data-a>
              {editable && can('invoices', 'edit') && <Btn icon="edit" disabled={locked} onClick={() => setModal('edit')}>{i.status === 'draft' ? 'Edit draft' : 'Edit invoice'}</Btn>}
              {i.status === 'draft' && can('invoices', 'edit') && <Btn kind="p" icon="right" busy={send.isPending} onClick={() => send.mutate(undefined)}>Send to client</Btn>}
              {i.status === 'sent' && can('invoices', 'edit') && <Btn kind="g" icon="money" onClick={() => setModal('pay')}>Record payment</Btn>}
              {editable && can('invoices', 'delete') && <Btn kind="d" icon="x" disabled={locked} onClick={() => setModal('void')}>Void</Btn>}
              <Btn icon="print" onClick={() => window.print()}>Print or save PDF</Btn>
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
            {modal === 'reject' && <ReasonModal title={`Payment not received for ${i.invoiceNo}`} label="What to tell the client" action="Mark not received" busy={reject.isPending} onClose={() => setModal('')} onSubmit={(r) => reject.mutate(r)}><p className="mut">The client's payment report is cleared and they get a notification with your note. The invoice stays open.</p></ReasonModal>}
            {modal === 'void' && <ReasonModal title={`Void ${i.invoiceNo}`} action="Void invoice" busy={voidM.isPending} onClose={() => setModal('')} onSubmit={(r) => voidM.mutate(r)}><p className="mut">{i.status === 'sent' ? `A reversal voucher is posted${i.kind === 'placement' ? ' and the costs become billable again' : ''}.` : 'The draft is cancelled.'}</p></ReasonModal>}
            {modal === 'edit' && (i.kind === 'general' ? <GeneralInvoiceModal i={i} onClose={() => setModal('')} onDone={done} /> : <EditDraft i={i} onClose={() => setModal('')} onDone={done} />)}
          </div>
        );
      }}
    </Loading>
  );
}

function PayModal({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const cb = useQ<Array<{ id: string; name: string; cashBank: { kind: string } }>>(['cash-bank'], '/accounting/cash-bank');
  // When the client reported the payment, start from their date and reference.
  const [v, setV] = useState({ paidOn: i.clientPaidOn ?? today(), method: 'bank_transfer', receivedIntoAccountId: '', reference: i.clientPaidRef ?? '', proofFileId: '' });
  const accounts = (cb.data ?? []).filter((a) => (v.method === 'cash' ? a.cashBank.kind === 'cash' : a.cashBank.kind === 'bank'));
  const m = useM(() => post<{ entryNo: string }>(`/invoices/${i.id}/payment`, { ...v, reference: v.reference || null, proofFileId: v.proofFileId || null }), { ok: (r) => `Payment recorded. Receipt voucher ${r.entryNo} posted.`, invalidate: [['badges']], onDone });
  return (
    <Modal title={`Payment for ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!v.receivedIntoAccountId} onClick={() => m.mutate(undefined)}>Record {money(i.total)}</Btn>}>
      <p>Only full payment is accepted: <b>{money(i.total)}</b>.</p>
      <div className="fg">
        <Field label="Paid on"><DateInput value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
        <Field label="Method">
          <Select value={v.method} onChange={(x) => setV({ ...v, method: x, receivedIntoAccountId: '' })} options={[{ value: 'bank_transfer', label: 'Bank transfer' }, { value: 'cash', label: 'Cash' }]} />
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

function EditDraft({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const preview = useQ<{ costs: Array<{ id: string; category: string; amountUsd: string; incurredOn: string; reimbursable: boolean }> }>(['invoice-preview', i.placementId], i.placementId ? `/invoices/preview/${i.placementId}` : null);
  const billed = i.lines.filter((l) => l.costId).map((l) => l.costId!);
  const [fee, setFee] = useState(i.placementFee);
  const [issueDate, setIssue] = useState(i.issueDate);
  const [notes, setNotes] = useState(i.notes ?? '');
  const [costIds, setCostIds] = useState<string[]>(billed);
  const [billTo, setBillTo] = useState(i.receivableAccountId ?? '');
  const [income, setIncome] = useState(i.incomeAccountId ?? '');
  const m = useM<void, { entryNo: string | null }>(() => patch(`/invoices/${i.id}`, { placementFee: fee, issueDate, notes: notes || null, costIds, receivableAccountId: billTo || null, incomeAccountId: income || null }), { ok: (r) => (r.entryNo ? `Invoice updated. New sales voucher ${r.entryNo} posted.` : 'Draft updated'), onDone });
  const all = [...i.lines.filter((l) => l.costId).map((l) => ({ id: l.costId!, category: l.description, amountUsd: l.amount, incurredOn: '', reimbursable: true })), ...(preview.data?.costs ?? [])];
  return (
    <Modal title={`Edit ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Placement fee (USD)"><input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
        <Field label="Issue date"><DateInput value={issueDate} onChange={(e) => setIssue(e.target.value)} /></Field>
        <InvoiceLedgerFields billTo={billTo} onBillTo={setBillTo} income={income} onIncome={setIncome} />
      </div>
      <b>Costs on this invoice</b>
      {all.length === 0 && <p className="mut">No costs to bill.</p>}
      {all.map((c) => (
        <label key={c.id} className="check">
          <input type="checkbox" checked={costIds.includes(c.id)} onChange={(e) => setCostIds(e.target.checked ? [...costIds, c.id] : costIds.filter((x) => x !== c.id))} />
          {c.category} · {money(c.amountUsd)}
        </label>
      ))}
      <Field label="Notes"><textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <p className="mut">Tax is recalculated from the client's rate (or the company default).</p>
      {i.status === 'sent' && <SentWarning />}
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

type GLine = { description: string; accountId: string; amount: string };
const okMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());

/** Create or edit an invoice that is not tied to a candidate (office services and the like). */
function GeneralInvoiceModal({ i, onClose, onDone }: { i?: InvoiceData; onClose: () => void; onDone: (id: string) => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const L = useInvoiceLedgers();
  const income = L.income;
  const [billTo, setBillTo] = useState(i?.receivableAccountId ?? '');
  // Picking a client fills in its own ledger (when one is linked) until someone chooses a ledger by hand.
  const [billToTouched, setBillToTouched] = useState(Boolean(i));
  const chooseClient = (orgId: string) => {
    setV((x) => ({ ...x, organisationId: orgId }));
    if (!billToTouched) setBillTo(L.forClient(orgId));
  };
  const [to, setTo] = useState<'client' | 'other'>(i ? (i.organisationId ? 'client' : 'other') : 'client');
  const [v, setV] = useState({
    organisationId: i?.organisationId ?? '',
    customerName: i?.customerName ?? '',
    customerDetails: i?.customerDetails ?? '',
    issueDate: i?.issueDate ?? today(),
    dueDate: i?.dueDate ?? '',
    applyTax: i ? Number(i.taxAmount) > 0 : true,
    notes: i?.notes ?? '',
  });
  const [lines, setLines] = useState<GLine[]>(
    i ? i.lines.filter((l) => l.kind === 'item').map((l) => ({ description: l.description, accountId: l.accountId ?? '', amount: l.amount })) : [{ description: '', accountId: '', amount: '' }],
  );
  const setLine = (n: number, p: Partial<GLine>) => setLines(lines.map((x, j) => (j === n ? { ...x, ...p } : x)));
  const body = {
    organisationId: to === 'client' ? v.organisationId || null : null,
    customerName: to === 'other' ? v.customerName.trim() || null : null,
    customerDetails: to === 'other' ? v.customerDetails.trim() || null : null,
    issueDate: v.issueDate,
    dueDate: v.dueDate || null,
    applyTax: v.applyTax,
    notes: v.notes.trim() || null,
    lines: lines.map((l) => ({ description: l.description.trim(), accountId: l.accountId, amount: l.amount.trim() })),
    receivableAccountId: billTo || null,
  };
  const m = useM<void, { id?: string; entryNo?: string | null }>(() => (i ? patch(`/invoices/${i.id}`, body) : post('/invoices/general', body)), {
    ok: (r) => (i ? (r.entryNo ? `Invoice updated. New sales voucher ${r.entryNo} posted.` : 'Invoice updated') : 'Draft invoice created'),
    invalidate: [['invoices']],
    onDone: (r) => onDone(i?.id ?? r.id!),
  });
  const shownTotal = lines.reduce((a, l) => a + (okMoney(l.amount) ? Number(l.amount) : 0), 0);
  const canSave = (to === 'client' ? Boolean(v.organisationId) : Boolean(v.customerName.trim())) && lines.length > 0 && lines.every((l) => l.description.trim() && l.accountId && okMoney(l.amount) && Number(l.amount) > 0);
  return (
    <Modal
      wide
      title={i ? `Edit ${i.invoiceNo}` : 'New other invoice'}
      onClose={onClose}
      footer={<Btn kind="p" busy={m.isPending} disabled={!canSave} onClick={() => m.mutate(undefined)}>{i ? 'Save' : 'Create draft invoice'}</Btn>}
    >
      <Tabs value={to} onChange={setTo} items={[['client', 'Bill a client'], ['other', 'Other customer']]} />
      <div className="fg" style={{ marginTop: 14 }}>
        {to === 'client' ? (
          <Field label="Client *">
            <Select value={v.organisationId} onChange={chooseClient} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="Choose client" />
          </Field>
        ) : (
          <>
            <Field label="Customer name *"><input value={v.customerName} maxLength={160} onChange={(e) => setV({ ...v, customerName: e.target.value })} /></Field>
            <Field label="Address, phone, tax no. (optional)"><textarea rows={2} value={v.customerDetails} maxLength={500} onChange={(e) => setV({ ...v, customerDetails: e.target.value })} /></Field>
          </>
        )}
        <Field label="Issue date"><DateInput value={v.issueDate} onChange={(e) => setV({ ...v, issueDate: e.target.value })} /></Field>
        <Field label="Due date (optional)" hint="Empty uses the payment terms"><DateInput value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></Field>
        <InvoiceLedgerFields billTo={billTo} onBillTo={(x) => (setBillTo(x), setBillToTouched(true))} />
      </div>
      <h4 style={{ margin: '16px 0 8px' }}>Items</h4>
      {income.length === 0 && !L.loading && <p className="mut">Create an income ledger first (Accounting › Ledgers).</p>}
      {lines.map((l, n) => (
        <div key={n} className="toolbar" style={{ marginBottom: 8 }}>
          <input className="inp" style={{ flex: 3, minWidth: 180 }} placeholder="Description" value={l.description} maxLength={300} onChange={(e) => setLine(n, { description: e.target.value })} aria-label={`Item ${n + 1} description`} />
          <Select className="inp" style={{ flex: 2, minWidth: 160 }} value={l.accountId} onChange={(v) => setLine(n, { accountId: v })} aria-label={`Item ${n + 1} income ledger`} placeholder="Income ledger" options={income.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }))} />
          <input className="inp" style={{ width: 120, textAlign: 'right' }} inputMode="decimal" placeholder="Amount" value={l.amount} onChange={(e) => setLine(n, { amount: e.target.value })} aria-label={`Item ${n + 1} amount`} />
          {lines.length > 1 && <Btn small kind="ghost" icon="trash" aria-label="Remove item" onClick={() => setLines(lines.filter((_, j) => j !== n))} />}
        </div>
      ))}
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <Btn small kind="s" icon="plus" disabled={lines.length >= 50} onClick={() => setLines([...lines, { description: '', accountId: '', amount: '' }])}>Item</Btn>
        <span>Subtotal <b>{amt(shownTotal)}</b></span>
      </div>
      <label className="check" style={{ marginTop: 12 }}>
        <input type="checkbox" checked={v.applyTax} onChange={(e) => setV({ ...v, applyTax: e.target.checked })} /> Add tax (client rate, or the company default)
      </label>
      <Field label="Notes (optional)"><textarea value={v.notes} maxLength={1000} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      {i?.status === 'sent' && <SentWarning />}
    </Modal>
  );
}
