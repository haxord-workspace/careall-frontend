import { useState } from 'react';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, SearchBox, Select, useEnter, useM, useQ } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { money } from '../../lib/format';
import type { Ledger } from './accounting';
import type { InvoiceItem } from './invoices';

/** Accounting › Items: what invoice lines bill. Each item credits its own income ledger. */
export function InvoiceItems() {
  const q = useQ<InvoiceItem[]>(['invoice-items'], '/invoices/items');
  const { can } = useAuth();
  const [edit, setEdit] = useState<InvoiceItem | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const ref = useEnter(q.data);
  const toggle = useM((x: InvoiceItem) => patch(`/invoices/items/${x.id}`, { isActive: !x.isActive }), { ok: 'Item updated', invalidate: [['invoice-items'], ['invoice-setup']] });
  const needle = search.trim().toLowerCase();
  const shown = (q.data ?? []).filter((x) => !needle || x.name.toLowerCase().includes(needle) || x.ledgerName.toLowerCase().includes(needle));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Items" sub="What an invoice line bills, such as Placement fee or Visa processing. Each item is credited to its income ledger.">
        {can('invoices', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New item</Btn>}
      </PageHead>
      <div className="toolbar" data-a>
        <SearchBox value={search} onChange={setSearch} placeholder="Search items" />
        {q.data && <span className="mut" style={{ fontSize: 13 }}>{shown.length} of {q.data.length}</span>}
      </div>
      <Card flat>
        <Loading q={q}>
          {() =>
            shown.length === 0 ? (
              <Empty icon="tag" title={q.data!.length ? 'No items found' : 'No items yet'} />
            ) : (
              <div className="tw fit">
                <table>
                  <thead><tr><th>Item</th><th>Income ledger</th><th className="r">Default rate</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {shown.map((x) => (
                      <tr key={x.id}>
                        <td><b>{x.name}</b></td>
                        <td className="mut">{x.ledgerCode} · {x.ledgerName}</td>
                        <td className="r">{x.defaultRate ? money(x.defaultRate) : ''}</td>
                        <td>{x.isActive ? <span className="pill ok">Active</span> : <span className="pill mu">Off</span>}</td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          {can('invoices', 'edit') && (
                            <>
                              <Btn small kind="ghost" icon="edit" onClick={() => setEdit(x)}>Edit</Btn>
                              <Btn small kind="ghost" busy={toggle.isPending && toggle.variables?.id === x.id} onClick={() => toggle.mutate(x)}>{x.isActive ? 'Turn off' : 'Turn on'}</Btn>
                            </>
                          )}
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
      {edit && <ItemModal x={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ItemModal({ x, onClose }: { x: InvoiceItem | null; onClose: () => void }) {
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const income = (ledgers.data ?? []).filter((l) => l.type === 'income' && (l.isActive || l.id === x?.incomeAccountId));
  const [v, setV] = useState({ name: x?.name ?? '', incomeAccountId: x?.incomeAccountId ?? '', defaultRate: x?.defaultRate ? String(Number(x.defaultRate)) : '' });
  const rateOk = !v.defaultRate.trim() || /^\d+(\.\d{1,2})?$/.test(v.defaultRate.trim());
  const body = { name: v.name.trim(), incomeAccountId: v.incomeAccountId, defaultRate: v.defaultRate.trim() || null };
  const m = useM(() => (x ? patch(`/invoices/items/${x.id}`, body) : post('/invoices/items', body)), {
    ok: x ? 'Item saved' : 'Item added',
    invalidate: [['invoice-items'], ['invoice-setup']],
    onDone: onClose,
  });
  return (
    <Modal title={x ? `Edit ${x.name}` : 'New item'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!v.name.trim() || !v.incomeAccountId || !rateOk} onClick={() => m.mutate(undefined)}>{x ? 'Save' : 'Add'}</Btn>}>
      <div className="fg">
        <Field label="Name *" hint="Shown on the invoice"><input value={v.name} maxLength={120} autoFocus onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Visa processing" /></Field>
        <Field label="Income ledger *"><Select value={v.incomeAccountId} onChange={(id) => setV({ ...v, incomeAccountId: id })} options={income.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))} placeholder="Choose" /></Field>
        <Field label="Default rate (optional)" hint="Filled in when the item is picked"><input inputMode="decimal" value={v.defaultRate} onChange={(e) => setV({ ...v, defaultRate: e.target.value })} placeholder="0.00" /></Field>
      </div>
    </Modal>
  );
}
