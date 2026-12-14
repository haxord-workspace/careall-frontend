import { useState } from 'react';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, SearchBox, Select, useEnter, useM, useQ } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export interface CostCentre {
  id: string;
  name: string;
  isActive: boolean;
  /** How many posted lines use it. */
  lines: number;
}

/** Cost centres for pickers: active ones, plus the one already chosen even if it was turned off since. */
export function useCostCentres(keep?: Array<string | null | undefined>) {
  const q = useQ<CostCentre[]>(['cost-centres'], '/accounting/cost-centres');
  const kept = new Set((keep ?? []).filter(Boolean));
  return (q.data ?? []).filter((c) => c.isActive || kept.has(c.id)).map((c) => ({ value: c.id, label: c.isActive ? c.name : `${c.name} (off)` }));
}

/** A cost centre picker. Empty means none. */
export function CostCentreSelect({ value, onChange, className, style, label }: { value: string; onChange: (v: string) => void; className?: string; style?: React.CSSProperties; label?: string }) {
  const opts = useCostCentres([value]);
  return <Select className={className} style={style} value={value} onChange={onChange} placeholder="No cost centre" options={opts} aria-label={label ?? 'Cost centre'} />;
}

/** Accounting › Cost centres: the list picked on invoice, voucher and bill lines. */
export function CostCentres() {
  const q = useQ<CostCentre[]>(['cost-centres'], '/accounting/cost-centres');
  const { can } = useAuth();
  const [edit, setEdit] = useState<CostCentre | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const ref = useEnter(q.data);
  const toggle = useM((c: CostCentre) => patch(`/accounting/cost-centres/${c.id}`, { isActive: !c.isActive }), { ok: 'Cost centre updated', invalidate: [['cost-centres']] });
  const needle = search.trim().toLowerCase();
  const shown = (q.data ?? []).filter((c) => !needle || c.name.toLowerCase().includes(needle));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Cost centres" sub="Pick one on each line of an invoice, voucher or bill. The day book and ledger statements show it next to the narration.">
        {can('accounting', 'create') && <Btn kind="p" icon="plus" onClick={() => setEdit('new')}>New cost centre</Btn>}
      </PageHead>
      <div className="toolbar" data-a>
        <SearchBox value={search} onChange={setSearch} placeholder="Search cost centres" />
        {q.data && <span className="mut" style={{ fontSize: 13 }}>{shown.length} of {q.data.length}</span>}
      </div>
      <Card flat>
        <Loading q={q}>
          {() =>
            shown.length === 0 ? (
              <Empty icon="tag" title={q.data!.length ? 'No cost centres found' : 'No cost centres yet'} />
            ) : (
              <div className="tw fit">
                <table>
                  <thead><tr><th>Cost centre</th><th>Status</th><th className="r">Lines</th><th /></tr></thead>
                  <tbody>
                    {shown.map((c) => (
                      <tr key={c.id}>
                        <td><b>{c.name}</b></td>
                        <td>{c.isActive ? <span className="pill ok">Active</span> : <span className="pill mu">Off</span>}</td>
                        <td className="r">{c.lines}</td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          {can('accounting', 'edit') && (
                            <>
                              <Btn small kind="ghost" icon="edit" onClick={() => setEdit(c)}>Rename</Btn>
                              <Btn small kind="ghost" busy={toggle.isPending && toggle.variables?.id === c.id} onClick={() => toggle.mutate(c)}>{c.isActive ? 'Turn off' : 'Turn on'}</Btn>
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
      {edit && <CostCentreModal c={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function CostCentreModal({ c, onClose }: { c: CostCentre | null; onClose: () => void }) {
  const [name, setName] = useState(c?.name ?? '');
  const m = useM(() => (c ? patch(`/accounting/cost-centres/${c.id}`, { name: name.trim() }) : post('/accounting/cost-centres', { name: name.trim() })), {
    ok: c ? 'Cost centre renamed' : 'Cost centre added',
    invalidate: [['cost-centres']],
    onDone: onClose,
  });
  return (
    <Modal title={c ? `Rename ${c.name}` : 'New cost centre'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!name.trim()} onClick={() => m.mutate(undefined)}>{c ? 'Save' : 'Add'}</Btn>}>
      <Field label="Name" hint="For example Head office, Saudi desk or Visa processing">
        <input value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && m.mutate(undefined)} />
      </Field>
    </Modal>
  );
}
