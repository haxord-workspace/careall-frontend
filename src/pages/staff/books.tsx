import { useState } from 'react';
import { Link } from 'react-router';
import { Btn, Card, DateInput, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, Select, useM, useQ } from '../../components/ui';
import { post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt, date, money, today } from '../../lib/format';
import type { Ledger } from './accounting';

const okMoney = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());
/** Display only: the server checks the real amounts. */
const cents = (s: string) => (okMoney(s) ? Math.round(Number(s.trim()) * 100) : 0);

// Advances ------------------------------------------------------------------------------------------------

interface Advance {
  id: string;
  organisationId: string | null;
  party: string;
  receivedOn: string;
  method: string;
  reference: string | null;
  amount: string;
  applied: string;
  unapplied: string;
  entryNo: string;
  entryId: string;
  ledger: string;
  cancelled: boolean;
  cancelReason: string | null;
}
interface AdvanceDetail extends Advance {
  applications: Array<{ paymentId: string; invoiceId: string; invoiceNo: string; amount: string; appliedOn: string; cancelled: boolean }>;
}
type OpenInv = { id: string; invoiceNo: string; issueDate: string; dueDate: string; balance: string; organisationId: string | null; party: string };

const METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'telebirr', label: 'Telebirr' },
  { value: 'cbe_birr', label: 'CBE Birr' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
];

/** Money a client pays before there is an invoice for it. It sits on their ledger until applied to invoices. */
export function Advances() {
  const { can } = useAuth();
  const q = useQ<Advance[]>(['advances'], '/receivables/advances');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Advances" sub="Money received before an invoice. Apply it to invoices when they are sent.">
        {can('invoices', 'edit') && <Btn kind="p" icon="plus" onClick={() => setCreating(true)}>Record advance</Btn>}
      </PageHead>
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? (
              <Empty icon="money" title="No advances" />
            ) : (
              <div className="tw">
                <table>
                  <thead><tr><th>Receipt</th><th>Customer</th><th>Received</th><th className="r">Amount</th><th className="r">Not yet applied</th><th /></tr></thead>
                  <tbody>
                    {q.data!.map((a) => (
                      <tr key={a.id} className="cl" onClick={() => setOpen(a.id)}>
                        <td><b>{a.entryNo}</b></td>
                        <td>{a.party}</td>
                        <td>{date(a.receivedOn)}</td>
                        <td className="r">{money(a.amount)}</td>
                        <td className="r"><b>{Number(a.unapplied) > 0 ? money(a.unapplied) : ''}</b></td>
                        <td>{a.cancelled && <span className="pill bd">Cancelled</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {creating && <AdvanceForm onClose={() => setCreating(false)} />}
      {open && <AdvanceView id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AdvanceForm({ onClose }: { onClose: () => void }) {
  const orgs = useQ<Array<{ id: string; name: string }>>(['organisations'], '/organisations');
  const cb = useQ<Array<{ id: string; name: string; cashBank: { kind: string } }>>(['cash-bank'], '/accounting/cash-bank');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const [v, setV] = useState({ organisationId: '', customerName: '', receivableAccountId: '', paidOn: today(), method: 'bank_transfer', receivedIntoAccountId: '', reference: '', amount: '', narration: '' });
  const books = (cb.data ?? []).filter((a) => (v.method === 'cash' ? a.cashBank.kind === 'cash' : a.cashBank.kind === 'bank'));
  const billTo = (ledgers.data ?? []).filter((l) => l.isActive && l.type === 'asset' && !l.cashBank && (!v.organisationId || l.organisationId === v.organisationId));
  const m = useM(
    () =>
      post<{ entryNo: string }>('/receivables/advances', {
        organisationId: v.organisationId || null,
        customerName: v.organisationId ? null : v.customerName.trim() || null,
        receivableAccountId: v.receivableAccountId || null,
        paidOn: v.paidOn,
        method: v.method,
        reference: v.reference.trim() || null,
        receivedIntoAccountId: v.receivedIntoAccountId,
        amount: v.amount.trim(),
        narration: v.narration.trim() || null,
      }),
    { ok: (r) => `Advance recorded. Receipt voucher ${r.entryNo} posted.`, invalidate: [['advances'], ['ageing']], onDone: onClose },
  );
  const ok = Boolean(v.receivedIntoAccountId && cents(v.amount) > 0 && (v.organisationId || v.customerName.trim() || v.receivableAccountId));
  return (
    <Modal title="Record advance" onClose={onClose} footer={<Btn kind="g" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Record {money(cents(v.amount) / 100)}</Btn>}>
      <div className="fg">
        <Field label="Client">
          <Select value={v.organisationId} onChange={(x) => setV({ ...v, organisationId: x, receivableAccountId: '' })} options={(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))} placeholder="Not a client" />
        </Field>
        {!v.organisationId && <Field label="Customer name"><input value={v.customerName} maxLength={160} onChange={(e) => setV({ ...v, customerName: e.target.value })} /></Field>}
        <Field label="Customer ledger (optional)" hint="Empty uses the client's own ledger">
          <Select value={v.receivableAccountId} onChange={(x) => setV({ ...v, receivableAccountId: x })} options={billTo.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))} placeholder="Automatic" />
        </Field>
        <Field label="Amount *"><input inputMode="decimal" placeholder="0.00" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Received on"><DateInput value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} /></Field>
        <Field label="Method"><Select value={v.method} onChange={(x) => setV({ ...v, method: x, receivedIntoAccountId: '' })} options={METHODS} /></Field>
        <Field label={v.method === 'cash' ? 'Cash account *' : 'Bank account *'}>
          <Select value={v.receivedIntoAccountId} onChange={(x) => setV({ ...v, receivedIntoAccountId: x })} options={books.map((a) => ({ value: a.id, label: a.name }))} placeholder="Choose" />
        </Field>
        <Field label="Reference"><input value={v.reference} maxLength={120} onChange={(e) => setV({ ...v, reference: e.target.value })} /></Field>
        <Field label="Narration (optional)" span><input value={v.narration} maxLength={300} onChange={(e) => setV({ ...v, narration: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function AdvanceView({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuth();
  const q = useQ<AdvanceDetail>(['advances', id], `/receivables/advances/${id}`);
  const [applying, setApplying] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const unapply = useM((v: { paymentId: string; reason: string }) => post(`/receivables/advances/${id}/applications/${v.paymentId}/cancel`, { reason: v.reason }), {
    ok: 'Application undone',
    invalidate: [['advances'], ['invoices'], ['ageing']],
    onDone: () => setUndo(null),
  });
  const a = q.data;
  return (
    <Modal wide title={a ? `Advance ${a.entryNo}` : 'Loading'} onClose={onClose}>
      <Loading q={q}>
        {() => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p>
              <b>{a!.party}</b> paid <b>{money(a!.amount)}</b> on {date(a!.receivedOn)} into {a!.ledger}. Not yet applied: <b>{money(a!.unapplied)}</b>.
              {a!.cancelled && <> <span className="pill bd">Cancelled</span> {a!.cancelReason}</>}
            </p>
            {can('invoices', 'edit') && !a!.cancelled && Number(a!.unapplied) > 0 && (
              <div><Btn kind="p" icon="check" onClick={() => setApplying(true)}>Apply to invoices</Btn></div>
            )}
            {a!.applications.length === 0 ? (
              <Empty icon="doc" title="Not applied to any invoice yet" />
            ) : (
              <div className="tw">
                <table>
                  <thead><tr><th>Invoice</th><th>Applied on</th><th className="r">Amount</th><th /></tr></thead>
                  <tbody>
                    {a!.applications.map((x) => (
                      <tr key={x.paymentId}>
                        <td><Link to={`/staff/accounting/invoices/${x.invoiceId}`}>{x.invoiceNo}</Link></td>
                        <td>{date(x.appliedOn)}</td>
                        <td className="r">{money(x.amount)}</td>
                        <td>
                          {x.cancelled ? <span className="pill bd">Undone</span> : can('invoices', 'edit') && <Btn small kind="ghost" onClick={() => setUndo(x.paymentId)}>Undo</Btn>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {applying && <ApplyModal a={a!} onClose={() => setApplying(false)} />}
            {undo && (
              <ReasonModal title="Undo this application" action="Undo" busy={unapply.isPending} onClose={() => setUndo(null)} onSubmit={(reason) => unapply.mutate({ paymentId: undo, reason })}>
                The invoice goes back to unpaid by this amount, and the money returns to the advance.
              </ReasonModal>
            )}
          </div>
        )}
      </Loading>
    </Modal>
  );
}

function ApplyModal({ a, onClose }: { a: Advance; onClose: () => void }) {
  const q = useQ<OpenInv[]>(['invoices', 'open', a.organisationId ?? ''], '/invoices/open', a.organisationId ? { organisationId: a.organisationId } : undefined);
  const [appliedOn, setAppliedOn] = useState(today());
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const rows = (q.data ?? []).filter((i) => (a.organisationId ? i.organisationId === a.organisationId : i.party === a.party));
  const allocations = Object.entries(amounts).filter(([, v]) => v.trim()).map(([invoiceId, amount]) => ({ invoiceId, amount: amount.trim() }));
  const total = allocations.reduce((s, x) => s + cents(x.amount), 0);
  const over = total > cents(a.unapplied);
  const bad = allocations.some((x) => !okMoney(x.amount) || cents(x.amount) > cents(rows.find((r) => r.id === x.invoiceId)?.balance ?? '0'));
  const m = useM(() => post('/receivables/advances/' + a.id + '/apply', { appliedOn, allocations }), {
    ok: 'Advance applied',
    invalidate: [['advances'], ['invoices'], ['ageing']],
    onDone: onClose,
  });
  return (
    <Modal
      wide
      title="Apply advance"
      onClose={onClose}
      footer={
        <>
          {over && <span className="pill bd">More than {money(a.unapplied)} available</span>}
          <Btn kind="p" busy={m.isPending} disabled={!allocations.length || over || bad} onClick={() => m.mutate(undefined)}>Apply {money(total / 100)}</Btn>
        </>
      }
    >
      <div className="fg">
        <Field label="Applied on"><DateInput value={appliedOn} onChange={(e) => setAppliedOn(e.target.value)} /></Field>
      </div>
      <Loading q={q}>
        {() =>
          rows.length === 0 ? (
            <Empty icon="check" title="No open invoices for this customer" />
          ) : (
            <div className="tw">
              <table>
                <thead><tr><th>Invoice</th><th>Due</th><th className="r">Balance</th><th className="r" style={{ width: 140 }}>Apply</th></tr></thead>
                <tbody>
                  {rows.map((i) => (
                    <tr key={i.id}>
                      <td><b>{i.invoiceNo}</b></td>
                      <td>{date(i.dueDate)}</td>
                      <td className="r">{amt(i.balance)}</td>
                      <td>
                        <input className="inp" inputMode="decimal" style={{ textAlign: 'right' }} placeholder="0.00" aria-label={`Apply to ${i.invoiceNo}`} value={amounts[i.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [i.id]: e.target.value })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loading>
    </Modal>
  );
}

// Financial years -----------------------------------------------------------------------------------------

interface Year {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  isClosed: boolean;
  closedAt: string | null;
  closingEntryNo: string | null;
}

/** Closing a year moves its profit to Retained earnings and blocks postings dated inside it. */
export function FinancialYears() {
  const { can, user } = useAuth();
  const q = useQ<Year[]>(['years'], '/accounting/years');
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState<Year | null>(null);
  const [reopening, setReopening] = useState<Year | null>(null);
  const reopen = useM((v: { id: string; reason: string }) => post<{ reversal: string }>(`/accounting/years/${v.id}/reopen`, { reason: v.reason }), {
    ok: (r) => `Year reopened. ${r.reversal} reversed the closing entry.`,
    invalidate: [['years']],
    onDone: () => setReopening(null),
  });
  const isSuper = user?.role.code === 'super_admin';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Financial years" sub="Close a year once its books are final. Its profit moves to Retained earnings, and nothing can be posted inside it.">
        {can('accounting', 'approve') && <Btn kind="p" icon="plus" onClick={() => setCreating(true)}>New year</Btn>}
      </PageHead>
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? (
              <Empty icon="lock" title="No financial years yet" />
            ) : (
              <div className="tw">
                <table>
                  <thead><tr><th>Year</th><th>From</th><th>To</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {q.data!.map((y) => (
                      <tr key={y.id}>
                        <td><b>{y.name}</b></td>
                        <td>{date(y.startsOn)}</td>
                        <td>{date(y.endsOn)}</td>
                        <td>{y.isClosed ? <><Pill s="closed">Closed</Pill> <span className="mut">{y.closingEntryNo}</span></> : <Pill s="active">Open</Pill>}</td>
                        <td className="r">
                          {!y.isClosed && can('accounting', 'approve') && <Btn small kind="p" icon="lock" onClick={() => setClosing(y)}>Close year</Btn>}
                          {y.isClosed && isSuper && <Btn small kind="ghost" icon="unlock" onClick={() => setReopening(y)}>Reopen</Btn>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {creating && <YearForm onClose={() => setCreating(false)} />}
      {closing && <CloseYear y={closing} onClose={() => setClosing(null)} />}
      {reopening && (
        <ReasonModal title={`Reopen ${reopening.name}`} action="Reopen" busy={reopen.isPending} onClose={() => setReopening(null)} onSubmit={(reason) => reopen.mutate({ id: reopening.id, reason })}>
          The closing entry is reversed so corrections can be posted. Close the year again when they are done.
        </ReasonModal>
      )}
    </div>
  );
}

function YearForm({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState({ name: '', startsOn: '', endsOn: '' });
  const m = useM(() => post('/accounting/years', v), { ok: 'Financial year added', invalidate: [['years']], onDone: onClose });
  const ok = Boolean(v.name.trim() && v.startsOn && v.endsOn && v.endsOn >= v.startsOn);
  return (
    <Modal title="New financial year" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!ok} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Name *" span><input value={v.name} maxLength={40} placeholder="e.g. 2025-26" onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Starts on *"><DateInput value={v.startsOn} onChange={(e) => setV({ ...v, startsOn: e.target.value })} /></Field>
        <Field label="Ends on *"><DateInput value={v.endsOn} onChange={(e) => setV({ ...v, endsOn: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function CloseYear({ y, onClose }: { y: Year; onClose: () => void }) {
  const q = useQ<{ ledgers: Array<{ id: string; code: string; name: string; type: string; balance: string }>; profit: string }>(['years', y.id, 'preview'], `/accounting/years/${y.id}/preview`);
  const m = useM(() => post<{ closingEntryNo: string }>(`/accounting/years/${y.id}/close`, {}), {
    ok: (r) => `${y.name} closed. Closing entry ${r.closingEntryNo} posted.`,
    invalidate: [['years']],
    onDone: onClose,
  });
  return (
    <Modal wide title={`Close ${y.name}`} onClose={onClose} footer={<Btn kind="p" icon="lock" busy={m.isPending} disabled={!q.data} onClick={() => m.mutate(undefined)}>Close year</Btn>}>
      <Loading q={q}>
        {() => (
          <>
            <p>
              On {date(y.endsOn)} one journal empties these income and expense ledgers into Retained earnings. {Number(q.data!.profit) >= 0 ? 'Profit' : 'Loss'} for the year: <b>{money(q.data!.profit.replace('-', ''))}</b>. After this, nothing can be posted between {date(y.startsOn)} and {date(y.endsOn)}.
            </p>
            <div className="tw">
              <table>
                <thead><tr><th>Ledger</th><th>Type</th><th className="r">Balance</th></tr></thead>
                <tbody>
                  {q.data!.ledgers.map((l) => (
                    <tr key={l.id}><td>{l.code} · {l.name}</td><td>{l.type === 'income' ? 'Income' : 'Expense'}</td><td className="r">{amt(l.balance)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Loading>
    </Modal>
  );
}
