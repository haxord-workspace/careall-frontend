import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { FileDrop } from '../../components/files';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt, date, label, money, today } from '../../lib/format';

interface InvRow {
  id: string;
  invoiceNo: string;
  issueDate: string;
  dueDate: string;
  total: string;
  status: string;
  organisation: string;
  partner: string | null;
  candidateRef: string;
  candidateName: string;
}

export function Invoices() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('status') ?? (sp.get('tab') === 'unbilled' ? 'unbilled' : 'all');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const list = useQ<InvRow[]>(['invoices'], tab === 'unbilled' ? null : '/invoices', { status: tab === 'all' ? undefined : tab, q: dq });
  const unbilled = useQ<Array<{ placementId: string; status: string; organisation: string; candidateRef: string; candidateName: string; unbilledCosts: string; selectedAt: string }>>(['unbilled'], tab === 'unbilled' ? '/invoices/unbilled' : null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(tab);
  const create = useM((placementId: string) => post<{ id: string }>('/invoices', { placementId }), { ok: 'Draft invoice created', onDone: (r) => nav(`/staff/invoices/${r.id}`) });
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Invoices" sub="One invoice per candidate: placement fee, costs Careall paid, and tax. Payments are recorded in full." />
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
        {tab !== 'unbilled' && <SearchBox value={q} onChange={setQ} placeholder="Invoice, candidate or client" />}
      </div>
      <Card flat>
        {tab === 'unbilled' ? (
          <Loading q={unbilled}>
            {() =>
              unbilled.data!.length === 0 ? (
                <Empty icon="check" title="Every active placement is invoiced" />
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr><th>Candidate</th><th>Client</th><th>Status</th><th className="r">Unbilled costs</th><th /></tr>
                    </thead>
                    <tbody>
                      {unbilled.data!.map((u) => (
                        <tr key={u.placementId}>
                          <td><b>{u.candidateName}</b> <span className="mut">{u.candidateRef}</span></td>
                          <td>{u.organisation}</td>
                          <td><Pill s={u.status} /></td>
                          <td className="r">{money(u.unbilledCosts)}</td>
                          <td>{can('invoices', 'create') && <Btn small kind="p" busy={create.isPending} onClick={() => create.mutate(u.placementId)}>Create invoice</Btn>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Loading>
        ) : (
          <Loading q={list}>
            {() =>
              list.data!.length === 0 ? (
                <Empty icon="doc" title="No invoices" />
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr><th>Invoice</th><th>Candidate</th><th>Client</th><th>Issued</th><th>Due</th><th>Status</th><th className="r">Total</th></tr>
                    </thead>
                    <tbody>
                      {list.data!.map((i) => (
                        <tr key={i.id} className="cl" onClick={() => nav(`/staff/invoices/${i.id}`)}>
                          <td><b>{i.invoiceNo}</b></td>
                          <td>{i.candidateName} <span className="mut">{i.candidateRef}</span></td>
                          <td>{i.organisation}{i.partner ? ` · ${i.partner}` : ''}</td>
                          <td>{date(i.issueDate)}</td>
                          <td>{date(i.dueDate)}</td>
                          <td><Pill s={i.status} /></td>
                          <td className="r"><b>{money(i.total)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Loading>
        )}
      </Card>
    </div>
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
  placementId: string;
  candidateId: string;
  lines: Array<{ id: string; lineNo: number; kind: string; description: string; amount: string; costId: string | null }>;
  organisation: { name: string; shortName: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null };
  partner: string | null;
  candidate: { refNo: string; fullName: string };
  payment: null | { paidOn: string; method: string; reference: string | null; amount: string; account?: string };
  company: { name: string; address: string };
  vouchers: Array<{ id: string; entryNo: string; type: string; date: string }>;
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
          <div className="mut">{[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone].filter(Boolean).join(' · ')}</div>
        </div>
        <div>
          <div className="mut" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>Candidate</div>
          <b>{i.candidate.fullName}</b>
          <div className="mut">{i.candidate.refNo}</div>
        </div>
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
  const [modal, setModal] = useState<'' | 'pay' | 'void' | 'edit'>('');
  const reload = () => q.refetch();
  const ref = useEnter(q.data?.status);
  const send = useM(() => post<{ entryNo: string }>(`/invoices/${id}/send`), { ok: (r) => `Sent. Sales voucher ${r.entryNo} posted.`, onDone: reload });
  const voidM = useM((reason: string) => post(`/invoices/${id}/void`, { reason }), { ok: 'Invoice voided', onDone: () => (setModal(''), reload()) });
  return (
    <Loading q={q}>
      {() => {
        const i = q.data!;
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a>
              <Link to="/staff/invoices">Invoices</Link> / {i.invoiceNo}
            </div>
            <div className="acts noprint" data-a>
              {i.status === 'draft' && can('invoices', 'edit') && <Btn icon="edit" onClick={() => setModal('edit')}>Edit draft</Btn>}
              {i.status === 'draft' && can('invoices', 'edit') && <Btn kind="p" icon="right" busy={send.isPending} onClick={() => send.mutate(undefined)}>Send to client</Btn>}
              {i.status === 'sent' && can('invoices', 'edit') && <Btn kind="g" icon="money" onClick={() => setModal('pay')}>Record payment</Btn>}
              {['draft', 'sent'].includes(i.status) && can('invoices', 'delete') && <Btn kind="d" icon="x" onClick={() => setModal('void')}>Void</Btn>}
              <Btn icon="print" onClick={() => window.print()}>Print or save PDF</Btn>
              <Link className="btn s" to={`/staff/processing/${i.placementId}`}>Placement</Link>
            </div>
            <InvoiceView i={i} />
            {i.vouchers.length > 0 && (
              <Card title="Vouchers" className="noprint">
                <div className="toolbar">
                  {i.vouchers.map((v) => (
                    <Link key={v.id} className="chip" to={`/staff/accounting/vouchers/${v.id}`}>{v.entryNo} · {label(v.type)} · {date(v.date)}</Link>
                  ))}
                </div>
              </Card>
            )}
            {modal === 'pay' && <PayModal i={i} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'void' && <ReasonModal title={`Void ${i.invoiceNo}`} action="Void invoice" busy={voidM.isPending} onClose={() => setModal('')} onSubmit={(r) => voidM.mutate(r)}><p className="mut">{i.status === 'sent' ? 'A reversal voucher is posted and the costs become billable again.' : 'The draft is cancelled.'}</p></ReasonModal>}
            {modal === 'edit' && <EditDraft i={i} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
          </div>
        );
      }}
    </Loading>
  );
}

function PayModal({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const cb = useQ<Array<{ id: string; name: string; cashBank: { kind: string } }>>(['cash-bank'], '/accounting/cash-bank');
  const [v, setV] = useState({ paidOn: today(), method: 'bank_transfer', receivedIntoAccountId: '', reference: '', proofFileId: '' });
  const accounts = (cb.data ?? []).filter((a) => (v.method === 'cash' ? a.cashBank.kind === 'cash' : a.cashBank.kind === 'bank'));
  const m = useM(() => post<{ entryNo: string }>(`/invoices/${i.id}/payment`, { ...v, reference: v.reference || null, proofFileId: v.proofFileId || null }), { ok: (r) => `Payment recorded. Receipt voucher ${r.entryNo} posted.`, onDone });
  return (
    <Modal title={`Payment for ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!v.receivedIntoAccountId} onClick={() => m.mutate(undefined)}>Record {money(i.total)}</Btn>}>
      <p>Only full payment is accepted: <b>{money(i.total)}</b>.</p>
      <div className="fg">
        <Field label="Paid on"><input type="date" value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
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
  const preview = useQ<{ costs: Array<{ id: string; category: string; amountUsd: string; incurredOn: string; reimbursable: boolean }> }>(['invoice-preview', i.placementId], `/invoices/preview/${i.placementId}`);
  const billed = i.lines.filter((l) => l.costId).map((l) => l.costId!);
  const [fee, setFee] = useState(i.placementFee);
  const [issueDate, setIssue] = useState(i.issueDate);
  const [notes, setNotes] = useState(i.notes ?? '');
  const [costIds, setCostIds] = useState<string[]>(billed);
  const m = useM(() => patch(`/invoices/${i.id}`, { placementFee: fee, issueDate, notes: notes || null, costIds }), { ok: 'Draft updated', onDone });
  const all = [...i.lines.filter((l) => l.costId).map((l) => ({ id: l.costId!, category: l.description, amountUsd: l.amount, incurredOn: '', reimbursable: true })), ...(preview.data?.costs ?? [])];
  return (
    <Modal title={`Edit ${i.invoiceNo}`} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Placement fee (USD)"><input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
        <Field label="Issue date"><input type="date" value={issueDate} onChange={(e) => setIssue(e.target.value)} /></Field>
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
    </Modal>
  );
}
