import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DocFoot, DocHead } from '../../components/docPrint';
import { Btn, Card, DateInput, Empty, Field, Loading, Modal, PageHead, PageOf, Pill, SearchBox, Select, Tabs, useDebounced, useM, usePagedQ, useQ } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt, date, label, money, today } from '../../lib/format';
import type { Ledger } from './accounting';

/** Quotations and proforma invoices: offers and requests for payment that do not touch the books until converted. */

interface DocRow {
  id: string;
  kind: 'quotation' | 'proforma';
  docNo: string;
  organisationId: string | null;
  party: string;
  issueDate: string;
  validUntil: string | null;
  expired: boolean;
  subtotal: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  status: string;
  invoiceId: string | null;
  invoiceNo: string | null;
}
interface DocLine { description: string; quantity: string | null; rate: string | null; amount: string; accountId?: string | null }
interface DocDetail extends DocRow { customerDetails: string | null; applyTax: boolean; notes: string | null; lines: DocLine[] }

const EVERY = { monthly: 'Month', quarterly: 'Quarter', yearly: 'Year' } as const;
const KIND_NAME = { quotation: 'Quotation', proforma: 'Proforma invoice' } as const;
const okMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());
const okQty = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim()) && Number(s) > 0;
/** Display only: the server works out the real totals. */
const cents = (s: string) => (okMoney(s) ? Math.round(Number(s.trim()) * 100) : 0);

export function Quotations() {
  const { can } = useAuth();
  const [kind, setKind] = useState<'quotation' | 'proforma'>('quotation');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { q: list, pager } = usePagedQ<DocRow>(['sales-documents'], '/sales-documents', { kind, status: status || undefined, q: dq || undefined });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Quotations and proforma" sub="Offers and advance requests. They stay out of the books until you turn one into an invoice.">
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => setCreating(true)}>New {kind === 'quotation' ? 'quotation' : 'proforma'}</Btn>}
      </PageHead>
      <div className="toolbar">
        <Tabs value={kind} onChange={setKind} items={[['quotation', 'Quotations'], ['proforma', 'Proforma']]} />
        <SearchBox value={q} onChange={setQ} placeholder="Number or customer" />
        <Select className="inp" value={status} onChange={setStatus} aria-label="Status" placeholder="Any status" options={['draft', 'sent', 'accepted', 'declined', 'converted', 'cancelled'].map((s) => ({ value: s, label: label(s) }))} />
      </div>
      <Card flat>
        <Loading q={list}>
          {() =>
            list.data!.total === 0 ? (
              <Empty icon="doc" title={kind === 'quotation' ? 'No quotations yet' : 'No proforma invoices yet'} />
            ) : (
              <PageOf rows={list.data!.items} pager={pager}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead>
                        <tr><th>Number</th><th>Customer</th><th>Issued</th><th>Valid until</th><th>Status</th><th className="r">Total</th></tr>
                      </thead>
                      <tbody>
                        {rows.map((d) => (
                          <tr key={d.id} className="cl" onClick={() => setOpen(d.id)}>
                            <td><b>{d.docNo}</b></td>
                            <td>{d.party}</td>
                            <td>{date(d.issueDate)}</td>
                            <td>{d.validUntil ? date(d.validUntil) : '–'}</td>
                            <td><Pill s={d.status} /> {d.expired && <span className="pill bd">Expired</span>} {d.invoiceNo && <span className="mut">{d.invoiceNo}</span>}</td>
                            <td className="r"><b>{money(d.total)}</b></td>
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
      </Card>
      {creating && <DocForm kind={kind} onClose={() => setCreating(false)} onDone={(id) => (setCreating(false), setOpen(id))} />}
      {open && <DocView id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function DocView({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuth();
  const nav = useNavigate();
  const q = useQ<DocDetail>(['sales-documents', id], `/sales-documents/${id}`);
  const [editing, setEditing] = useState(false);
  const inv = [['sales-documents']];
  const setStatus = useM((s: string) => post(`/sales-documents/${id}/status`, { status: s }), { ok: 'Status updated', invalidate: inv });
  const convert = useM(() => post<{ invoiceId: string; invoiceNo: string }>(`/sales-documents/${id}/convert`, {}), {
    ok: (r) => `Draft invoice ${r.invoiceNo} created`,
    invalidate: [...inv, ['invoices']],
    onDone: (r) => nav(`/staff/accounting/invoices/${r.invoiceId}`),
  });
  const d = q.data;
  const open = d && ['draft', 'sent', 'accepted'].includes(d.status);
  return (
    <Modal wide title={d ? `${KIND_NAME[d.kind]} ${d.docNo}` : 'Loading'} onClose={onClose}>
      <Loading q={q}>
        {() => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="toolbar noprint">
              <Pill s={d!.status} />
              {d!.invoiceNo && <span className="mut">Became invoice {d!.invoiceNo}</span>}
              <span style={{ flex: 1 }} />
              <Btn small icon="print" onClick={() => window.print()}>Print</Btn>
              {can('invoices', 'edit') && ['draft', 'sent'].includes(d!.status) && <Btn small icon="edit" onClick={() => setEditing(true)}>Edit</Btn>}
              {can('invoices', 'edit') && d!.status === 'draft' && <Btn small busy={setStatus.isPending} onClick={() => setStatus.mutate('sent')}>Mark sent</Btn>}
              {can('invoices', 'edit') && d!.status === 'sent' && (
                <>
                  <Btn small busy={setStatus.isPending} onClick={() => setStatus.mutate('accepted')}>Accepted</Btn>
                  <Btn small busy={setStatus.isPending} onClick={() => setStatus.mutate('declined')}>Declined</Btn>
                </>
              )}
              {can('invoices', 'edit') && open && <Btn small kind="d" busy={setStatus.isPending} onClick={() => setStatus.mutate('cancelled')}>Cancel</Btn>}
              {can('invoices', 'create') && open && <Btn small kind="p" icon="doc" busy={convert.isPending} onClick={() => convert.mutate(undefined)}>Make draft invoice</Btn>}
            </div>
            <div className="doc-print">
              <DocHead
                title={KIND_NAME[d!.kind]}
                lines={[`No. ${d!.docNo}`, `Date: ${date(d!.issueDate)}`, d!.validUntil ? `Valid until: ${date(d!.validUntil)}` : null]}
                party={<><b>{d!.party}</b>{d!.customerDetails && <div style={{ whiteSpace: 'pre-line' }}>{d!.customerDetails}</div>}</>}
              />
              <div className="tw">
                <table>
                  <thead><tr><th>#</th><th>Description</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
                  <tbody>
                    {d!.lines.map((l, n) => (
                      <tr key={n}><td>{n + 1}</td><td>{l.description}</td><td className="r">{l.quantity ?? ''}</td><td className="r">{l.rate ? amt(l.rate) : ''}</td><td className="r">{amt(l.amount)}</td></tr>
                    ))}
                    <tr className="grp"><td colSpan={4}>Subtotal</td><td className="r">{amt(d!.subtotal)}</td></tr>
                    {Number(d!.taxAmount) > 0 && <tr><td colSpan={4}>VAT {Number(d!.taxRate)}%</td><td className="r">{amt(d!.taxAmount)}</td></tr>}
                    <tr className="grp"><td colSpan={4}><b>Total</b></td><td className="r"><b>{money(d!.total)}</b></td></tr>
                  </tbody>
                </table>
              </div>
              {d!.notes && <p style={{ whiteSpace: 'pre-line', marginTop: 10 }}>{d!.notes}</p>}
              {d!.kind === 'proforma' && <p className="mut" style={{ marginTop: 10 }}>This is a proforma invoice, a request for payment. It is not a tax invoice.</p>}
              <DocFoot signatures={['Prepared by', 'Approved by']} />
            </div>
            {editing && <DocForm kind={d!.kind} doc={d} onClose={() => setEditing(false)} onDone={() => setEditing(false)} />}
          </div>
        )}
      </Loading>
    </Modal>
  );
}

function DocForm({ kind, doc, onClose, onDone }: { kind: 'quotation' | 'proforma'; doc?: DocDetail; onClose: () => void; onDone: (id: string) => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const setup = useQ<{ vatRate: string }>(['invoice-setup'], '/invoices/setup');
  const [orgId, setOrgId] = useState(doc?.organisationId ?? '');
  const [customerName, setCustomerName] = useState(doc && !doc.organisationId ? doc.party : '');
  const [customerDetails, setCustomerDetails] = useState(doc?.customerDetails ?? '');
  const [issueDate, setIssueDate] = useState(doc?.issueDate ?? today());
  const [validUntil, setValidUntil] = useState(doc?.validUntil ?? '');
  const [applyTax, setApplyTax] = useState(doc?.applyTax ?? false);
  const [taxRate, setTaxRate] = useState(doc?.applyTax ? String(Number(doc.taxRate)) : '');
  const [notes, setNotes] = useState(doc?.notes ?? '');
  const [lines, setLines] = useState<Array<{ description: string; quantity: string; rate: string }>>(
    doc?.lines.map((l) => ({ description: l.description, quantity: l.quantity ?? '1', rate: l.rate ?? l.amount })) ?? [{ description: '', quantity: '1', rate: '' }],
  );
  const setLine = (n: number, k: 'description' | 'quantity' | 'rate', v: string) => setLines((ls) => ls.map((l, j) => (j === n ? { ...l, [k]: v } : l)));
  const body = {
    ...(doc ? {} : { kind }),
    organisationId: orgId || null,
    customerName: orgId ? null : customerName.trim() || null,
    customerDetails: orgId ? null : customerDetails.trim() || null,
    issueDate,
    validUntil: validUntil || null,
    applyTax,
    taxRate: applyTax && taxRate.trim() ? taxRate.trim() : null,
    lines: lines.map((l) => ({ description: l.description.trim(), quantity: l.quantity.trim() || '1', rate: l.rate.trim() })),
    notes: notes.trim() || null,
  };
  const m = useM<void, { id?: string }>(() => (doc ? patch(`/sales-documents/${doc.id}`, body) : post('/sales-documents', body)), {
    ok: doc ? 'Saved' : `${KIND_NAME[kind]} created`,
    invalidate: [['sales-documents']],
    onDone: (r) => onDone(doc?.id ?? r.id!),
  });
  const sub = lines.reduce((a, l) => a + Math.round(cents(l.rate) * Number(okQty(l.quantity) ? l.quantity : 0)), 0);
  const vat = applyTax ? Math.round((sub * Number(taxRate.trim() || setup.data?.vatRate || 0)) / 100) : 0;
  const ok = Boolean(orgId || customerName.trim()) && lines.every((l) => l.description.trim() && okMoney(l.rate) && okQty(l.quantity || '1')) && (!applyTax || !taxRate.trim() || /^\d{1,2}(\.\d{1,2})?$/.test(taxRate.trim()));
  return (
    <Modal
      wide
      title={doc ? `Edit ${doc.docNo}` : `New ${KIND_NAME[kind].toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <span className="inv-total">Total <b>{amt((sub + vat) / 100)}</b></span>
          <Btn kind="p" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Save</Btn>
        </>
      }
    >
      <div className="fg">
        <Field label="Client (optional)">
          <Select value={orgId} onChange={setOrgId} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="Not a client yet" />
        </Field>
        {!orgId && <Field label="Customer name *"><input value={customerName} maxLength={160} onChange={(e) => setCustomerName(e.target.value)} /></Field>}
        {!orgId && <Field label="Customer address and contact (optional)" span><textarea value={customerDetails} maxLength={500} onChange={(e) => setCustomerDetails(e.target.value)} /></Field>}
        <Field label="Date"><DateInput value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
        <Field label="Valid until (optional)"><DateInput value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
      </div>
      <div className="tw" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>Description</th><th className="r" style={{ width: 90 }}>Qty</th><th className="r" style={{ width: 130 }}>Rate</th><th /></tr></thead>
          <tbody>
            {lines.map((l, n) => (
              <tr key={n}>
                <td><input className="inp" value={l.description} maxLength={300} aria-label={`Line ${n + 1} description`} onChange={(e) => setLine(n, 'description', e.target.value)} /></td>
                <td><input className="inp" inputMode="decimal" style={{ textAlign: 'right' }} value={l.quantity} aria-label={`Line ${n + 1} quantity`} onChange={(e) => setLine(n, 'quantity', e.target.value)} /></td>
                <td><input className="inp" inputMode="decimal" style={{ textAlign: 'right' }} placeholder="0.00" value={l.rate} aria-label={`Line ${n + 1} rate`} onChange={(e) => setLine(n, 'rate', e.target.value)} /></td>
                <td>{lines.length > 1 && <Btn small kind="ghost" icon="trash" aria-label={`Remove line ${n + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== n))} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="toolbar" style={{ gap: 10, alignItems: 'center', marginTop: 8 }}>
        <Btn small kind="s" icon="plus" disabled={lines.length >= 200} onClick={() => setLines([...lines, { description: '', quantity: '1', rate: '' }])}>Line</Btn>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={applyTax} onChange={(e) => setApplyTax(e.target.checked)} /> Add VAT</label>
        {applyTax && <input className="inp" style={{ width: 90, height: 38, textAlign: 'right' }} inputMode="decimal" value={taxRate} placeholder={setup.data?.vatRate ?? '15'} onChange={(e) => setTaxRate(e.target.value)} aria-label="VAT rate %" />}
      </div>
      <Field label="Notes (optional)"><textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="Terms, payment details or scope" /></Field>
    </Modal>
  );
}

// Recurring invoices ---------------------------------------------------------------------------------------

interface Recurring {
  id: string;
  name: string;
  frequency: 'monthly' | 'quarterly' | 'yearly';
  nextRunOn: string;
  endsOn: string | null;
  dueDays: number;
  isActive: boolean;
  lastRunOn: string | null;
  lastInvoiceId: string | null;
  lastInvoiceNo: string | null;
  template: { organisationId?: string | null; customerName?: string | null; receivableAccountId?: string | null; applyTax?: boolean; taxRate?: string | null; notes?: string | null; lines?: Array<{ description: string; quantity?: string | null; rate?: string | null; amount?: string | null }> };
}

export function RecurringInvoices() {
  const { can } = useAuth();
  const nav = useNavigate();
  const q = useQ<Recurring[]>(['recurring-invoices'], '/recurring-invoices');
  const [edit, setEdit] = useState<Recurring | 'new' | null>(null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Recurring invoices" sub="Each run makes a draft invoice on its date. Nothing is posted or sent until you check the draft and send it.">
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New schedule</Btn>}
      </PageHead>
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? (
              <Empty icon="refresh" title="No recurring invoices" />
            ) : (
              <div className="tw">
                <table>
                  <thead><tr><th>Name</th><th>Every</th><th>Next run</th><th>Ends</th><th>Last invoice</th><th>Status</th></tr></thead>
                  <tbody>
                    {q.data!.map((r) => (
                      <tr key={r.id} className={can('invoices', 'edit') ? 'cl' : ''} onClick={() => can('invoices', 'edit') && setEdit(r)}>
                        <td><b>{r.name}</b></td>
                        <td>{EVERY[r.frequency]}</td>
                        <td>{r.isActive ? date(r.nextRunOn) : '–'}</td>
                        <td>{r.endsOn ? date(r.endsOn) : 'No end'}</td>
                        <td>{r.lastInvoiceId ? <a href={`/staff/accounting/invoices/${r.lastInvoiceId}`} onClick={(e) => (e.preventDefault(), e.stopPropagation(), nav(`/staff/accounting/invoices/${r.lastInvoiceId}`))}>{r.lastInvoiceNo}</a> : '–'}</td>
                        <td><Pill s={r.isActive ? 'active' : 'suspended'}>{r.isActive ? 'Active' : 'Stopped'}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {edit && <RecurringForm r={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function RecurringForm({ r, onClose }: { r: Recurring | null; onClose: () => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const t = r?.template ?? {};
  const [name, setName] = useState(r?.name ?? '');
  const [orgId, setOrgId] = useState(t.organisationId ?? '');
  const [billTo, setBillTo] = useState(t.receivableAccountId ?? '');
  const [lines, setLines] = useState(() => (t.lines?.length ? t.lines.map((l) => ({ description: l.description, amount: l.amount ?? l.rate ?? '' })) : [{ description: '', amount: '' }]));
  const [applyTax, setApplyTax] = useState(t.applyTax ?? false);
  const [notes, setNotes] = useState(t.notes ?? '');
  const [frequency, setFrequency] = useState<Recurring['frequency']>(r?.frequency ?? 'monthly');
  const [nextRunOn, setNextRunOn] = useState(r?.nextRunOn ?? today());
  const [endsOn, setEndsOn] = useState(r?.endsOn ?? '');
  const [dueDays, setDueDays] = useState(String(r?.dueDays ?? 30));
  const [isActive, setIsActive] = useState(r?.isActive ?? true);
  const billToOpts = (ledgers.data ?? []).filter((l) => l.isActive && l.type === 'asset' && !l.cashBank && (!orgId || l.organisationId === orgId)).map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
  const pickClient = (id: string) => {
    setOrgId(id);
    setBillTo((ledgers.data ?? []).find((l) => l.organisationId === id && l.type === 'asset')?.id ?? '');
  };
  const party = (orgs.data ?? []).find((o) => o.id === orgId)?.name ?? (ledgers.data ?? []).find((l) => l.id === billTo)?.name ?? null;
  const body = {
    name: name.trim(),
    frequency,
    nextRunOn,
    endsOn: endsOn || null,
    dueDays: Number(dueDays),
    isActive,
    template: {
      organisationId: orgId || null,
      customerName: orgId ? null : party,
      customerDetails: null,
      applyTax,
      receivableAccountId: billTo || null,
      notes: notes.trim() || null,
      lines: lines.map((l) => ({ description: l.description.trim(), quantity: '1', rate: l.amount.trim() })),
    },
  };
  const m = useM(() => (r ? patch(`/recurring-invoices/${r.id}`, body) : post('/recurring-invoices', body)), { ok: 'Schedule saved', invalidate: [['recurring-invoices']], onDone: onClose });
  const ok = Boolean(name.trim() && billTo && nextRunOn && /^\d{1,3}$/.test(dueDays)) && lines.every((l) => l.description.trim() && okMoney(l.amount));
  return (
    <Modal wide title={r ? `Edit ${r.name}` : 'New recurring invoice'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Name *" span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Monthly service fee, Al Noor" /></Field>
        <Field label="Client (optional)"><Select value={orgId} onChange={pickClient} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="No client" /></Field>
        <Field label="Bill to ledger *"><Select value={billTo} onChange={setBillTo} options={billToOpts} placeholder="Choose ledger" /></Field>
        <Field label="Every"><Select value={frequency} onChange={(x) => setFrequency(x as Recurring['frequency'])} options={[{ value: 'monthly', label: 'Month' }, { value: 'quarterly', label: 'Quarter' }, { value: 'yearly', label: 'Year' }]} /></Field>
        <Field label={r ? 'Next run *' : 'First run *'}><DateInput value={nextRunOn} onChange={(e) => setNextRunOn(e.target.value)} /></Field>
        <Field label="Ends on (optional)"><DateInput value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></Field>
        <Field label="Due after (days)"><input inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value)} /></Field>
      </div>
      <div className="tw" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>Description</th><th className="r" style={{ width: 140 }}>Amount</th><th /></tr></thead>
          <tbody>
            {lines.map((l, n) => (
              <tr key={n}>
                <td><input className="inp" value={l.description} maxLength={300} aria-label={`Line ${n + 1} description`} onChange={(e) => setLines(lines.map((x, j) => (j === n ? { ...x, description: e.target.value } : x)))} /></td>
                <td><input className="inp" inputMode="decimal" style={{ textAlign: 'right' }} placeholder="0.00" value={l.amount} aria-label={`Line ${n + 1} amount`} onChange={(e) => setLines(lines.map((x, j) => (j === n ? { ...x, amount: e.target.value } : x)))} /></td>
                <td>{lines.length > 1 && <Btn small kind="ghost" icon="trash" aria-label={`Remove line ${n + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== n))} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="toolbar" style={{ gap: 10, alignItems: 'center', marginTop: 8 }}>
        <Btn small kind="s" icon="plus" onClick={() => setLines([...lines, { description: '', amount: '' }])}>Line</Btn>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={applyTax} onChange={(e) => setApplyTax(e.target.checked)} /> Add VAT</label>
        {r && <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>}
      </div>
      <Field label="Notes (optional)"><textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="Shown on each invoice" /></Field>
    </Modal>
  );
}
