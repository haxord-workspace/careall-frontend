import { useState } from 'react';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, SearchBox, Select, useEnter, useM, useQ } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt } from '../../lib/format';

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

/** One cost centre with an amount or a percentage, shown for information only (never added to a total). */
export type CcShareRow = { cc: string; mode: 'amt' | 'pct'; value: string };
export const blankShare = (): CcShareRow => ({ cc: '', mode: 'amt', value: '' });
const okNum = (s: string) => /^\d+(\.\d{1,2})?$/.test(s.trim());

/** Rows from the API's shown amount and percentage. */
export function shareRow(cc: string | null | undefined, amount: string | null | undefined, percent: string | null | undefined): CcShareRow {
  if (percent != null) return { cc: cc ?? '', mode: 'pct', value: String(Number(percent)) };
  return { cc: cc ?? '', mode: 'amt', value: amount != null ? amount : '' };
}

/** What a row shows, in cents. A percentage is a share of the base. The API works out the saved amount itself. */
export function shareCents(r: CcShareRow, baseCents: number) {
  if (!okNum(r.value)) return 0;
  return r.mode === 'pct' ? Math.round((baseCents * Number(r.value)) / 100) : Math.round(Number(r.value) * 100);
}

/** The amount or percentage for the API, or nothing when the row has no value. */
export function shareValue(r: CcShareRow): { shownAmount: string | null; shownPercent: string | null } {
  if (!okNum(r.value)) return { shownAmount: null, shownPercent: null };
  return r.mode === 'pct' ? { shownAmount: null, shownPercent: r.value.trim() } : { shownAmount: r.value.trim(), shownPercent: null };
}

/** A voucher line's breakdown as the API takes it: every row with a cost centre and a value. */
export function sharesForApi(rows: CcShareRow[]) {
  return rows.filter((r) => r.cc && okNum(r.value)).map((r) => (r.mode === 'pct' ? { costCentreId: r.cc, percent: r.value.trim() } : { costCentreId: r.cc, amount: r.value.trim() }));
}

/** Why the rows cannot be saved yet, or null. needValues: every chosen cost centre needs an amount once there are two. */
export function sharesProblem(rows: CcShareRow[], needValues = false): string | null {
  const chosen = rows.filter((r) => r.cc);
  if (new Set(chosen.map((r) => r.cc)).size !== chosen.length) return 'The same cost centre is listed twice';
  for (const r of rows) {
    if (!r.value.trim()) continue;
    if (!okNum(r.value)) return 'Enter cost centre amounts like 250 or 250.50';
    if (r.mode === 'pct' && (Number(r.value) <= 0 || Number(r.value) > 100)) return 'A cost centre percentage must be above 0 and up to 100';
  }
  if (needValues && chosen.length > 1 && chosen.some((r) => !r.value.trim())) return 'Enter an amount or a percentage for each cost centre';
  return null;
}

/**
 * Several cost centres, each with an amount or a percentage of the base. For information only: what is entered here
 * is shown on the invoice or voucher and never added to its total.
 */
export function CostCentreShares({ rows, onChange, baseCents, needValues }: { rows: CcShareRow[]; onChange: (rows: CcShareRow[]) => void; baseCents: number; needValues?: boolean }) {
  const opts = useCostCentres(rows.map((r) => r.cc));
  const set = (n: number, v: Partial<CcShareRow>) => onChange(rows.map((x, j) => (j === n ? { ...x, ...v } : x)));
  const valued = rows.filter((r) => r.cc && okNum(r.value));
  const sum = valued.reduce((a, r) => a + shareCents(r, baseCents), 0);
  const problem = sharesProblem(rows, needValues);
  return (
    <div className="inv-ccs">
      {rows.map((r, n) => (
        <div key={n} className="inv-cc">
          <Select value={r.cc} onChange={(x) => set(n, { cc: x })} placeholder="No cost centre" options={opts} aria-label={`Cost centre ${n + 1}`} />
          <input
            className="inp cc-val"
            inputMode="decimal"
            placeholder={r.mode === 'pct' ? '%' : '0.00'}
            value={r.value}
            disabled={!r.cc}
            onChange={(e) => set(n, { value: e.target.value })}
            aria-label={`Cost centre ${n + 1} ${r.mode === 'pct' ? 'percentage' : 'amount'}`}
            title={r.mode === 'pct' && okNum(r.value) ? amt(shareCents(r, baseCents) / 100) : undefined}
          />
          <Btn small kind="s" disabled={!r.cc} onClick={() => set(n, { mode: r.mode === 'pct' ? 'amt' : 'pct' })} aria-label={`Cost centre ${n + 1}: switch to ${r.mode === 'pct' ? 'amount' : 'percentage'}`} title="Switch between amount and percentage">
            {r.mode === 'pct' ? '%' : 'Amt'}
          </Btn>
          {rows.length > 1 && <Btn small kind="ghost" icon="trash" aria-label={`Remove cost centre ${n + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== n))} />}
        </div>
      ))}
      <Btn small kind="s" icon="plus" disabled={rows.length >= 20} onClick={() => onChange([...rows, blankShare()])}>Cost centre</Btn>
      {problem ? (
        <span className="pill bd">{problem}</span>
      ) : valued.length > 0 ? (
        <span className="mut" style={{ fontSize: 12 }}>
          Cost centre amounts {amt(sum / 100)}{baseCents > 0 ? ` of ${amt(baseCents / 100)}` : ''}. Shown for information, not added to the total.
        </span>
      ) : null}
    </div>
  );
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
