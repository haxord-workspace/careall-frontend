import { useEffect, useState } from 'react';
import { FileDrop, LogoImg, SecureImg } from '../../components/files';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, Select, useEnter, useM, useQ, useToast, Paged, DateInput } from '../../components/ui';
import { Flag } from '../../components/flag';
import { del, patch, post, put } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, dateTime, label, today } from '../../lib/format';
import { TempPassword } from './clients';
import type { Ledger } from './accounting';
import type { Country } from './candidateNew';

function SettingCard({ k, title, children, value, onSave }: { k: string; title: string; children: React.ReactNode; value: unknown; onSave?: () => void }) {
  const { can } = useAuth();
  const m = useM(() => put(`/settings/${k}`, { value }), { ok: `${title} saved`, invalidate: [['settings'], ['branding']], onDone: onSave });
  return (
    <Card title={title} actions={can('settings', 'edit') && <Btn small kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      {children}
    </Card>
  );
}

export function SettingsPage() {
  const q = useQ<any>(['settings'], '/settings');
  const ledgers = useQ<Ledger[]>(['ledgers'], '/accounting/ledgers');
  const [s, setS] = useState<any>(null);
  useEffect(() => {
    if (q.data) setS(structuredClone(q.data));
  }, [q.data]);
  const ref = useEnter(Boolean(s));
  const set = (key: string, v: unknown) => setS((x: any) => ({ ...x, [key]: v }));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Company and tax" sub="Defaults used across the system. A client's own tax rate or guarantee overrides these." />
      <Loading q={q}>
        {() =>
          !s ? null : (
            <>
              <div className="g2 items-start">
                <SettingCard k="company" title="Company" value={s.company}>
                  <div className="fg">
                    <Field label="Name"><input value={s.company.name} onChange={(e) => set('company', { ...s.company, name: e.target.value })} /></Field>
                    <Field label="Address" span><textarea value={s.company.address} onChange={(e) => set('company', { ...s.company, address: e.target.value })} /></Field>
                    <Field label="Phone / WhatsApp" hint="Shown on the Careall CV"><input value={s.company.phone ?? ''} placeholder="+251 …" onChange={(e) => set('company', { ...s.company, phone: e.target.value })} /></Field>
                    <Field label="Email"><input type="email" value={s.company.email ?? ''} onChange={(e) => set('company', { ...s.company, email: e.target.value })} /></Field>
                    <Field label="Website"><input value={s.company.website ?? ''} placeholder="www.…" onChange={(e) => set('company', { ...s.company, website: e.target.value })} /></Field>
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <FileDrop kind="logo" accept="image/png,image/jpeg,image/svg+xml,image/webp" label="Company logo" hint="PNG or SVG. Served from the CDN." previewId={s.company.logo_file_id} onUploaded={(id) => set('company', { ...s.company, logo_file_id: id })} />
                    {(s.branding?.logoUrl || s.company.logo_file_id) && <LogoImg src={s.branding?.logoUrl} fileId={s.company.logo_file_id} alt="Current logo" style={{ height: 48, marginTop: 10, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)', padding: 4, objectFit: 'contain' }} />}
                  </div>
                </SettingCard>
                {s.invoice_letter && (() => {
                  const L = s.invoice_letter;
                  const setL = (patch: Record<string, unknown>) => set('invoice_letter', { ...L, ...patch });
                  const setB = (k: string, v: string) => setL({ bank: { ...L.bank, [k]: v } });
                  return (
                    <SettingCard k="invoice_letter" title="Invoice letter, bank details and seal" value={L}>
                      <div className="fg">
                        <Field label="Opening text" span hint="{invoiceNo} is replaced by the invoice number"><textarea value={L.intro} onChange={(e) => setL({ intro: e.target.value })} /></Field>
                        <Field label="Closing text" span><textarea value={L.closing} onChange={(e) => setL({ closing: e.target.value })} /></Field>
                        <Field label="Signed by"><input value={L.signatory} onChange={(e) => setL({ signatory: e.target.value })} /></Field>
                        <Field label="Title (optional)"><input value={L.signatory_title} onChange={(e) => setL({ signatory_title: e.target.value })} /></Field>
                        <Field label="Account holder name"><input value={L.bank.holder} onChange={(e) => setB('holder', e.target.value)} /></Field>
                        <Field label="Bank name"><input value={L.bank.bank} onChange={(e) => setB('bank', e.target.value)} /></Field>
                        <Field label="Account number"><input value={L.bank.account} onChange={(e) => setB('account', e.target.value)} /></Field>
                        <Field label="Branch name"><input value={L.bank.branch} onChange={(e) => setB('branch', e.target.value)} /></Field>
                        <Field label="SWIFT code"><input value={L.bank.swift} onChange={(e) => setB('swift', e.target.value.toUpperCase())} /></Field>
                      </div>
                      <div style={{ marginTop: 12 }}>
                        <FileDrop kind="document" image accept="image/png,image/jpeg,image/webp" label="Company seal" hint="PNG with a white or clear background works best. Stored privately and only added to invoices." previewId={L.seal_file_id} onUploaded={(id) => setL({ seal_file_id: id })} />
                        {L.seal_file_id && (
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10 }}>
                            <span style={{ height: 90, display: "inline-block" }} className="seal-prev"><SecureImg id={L.seal_file_id} alt="Current seal" /></span>
                            <Btn small kind="d" icon="x" onClick={() => setL({ seal_file_id: null })}>Remove seal</Btn>
                          </div>
                        )}
                      </div>
                    </SettingCard>
                  );
                })()}
                <SettingCard k="tax" title="Tax" value={{ rate: Number(s.tax.rate), base: s.tax.base }}>
                  <div className="fg">
                    <Field label="Default rate %"><input inputMode="decimal" value={s.tax.rate} onChange={(e) => set('tax', { ...s.tax, rate: e.target.value })} /></Field>
                    <Field label="Taxed on">
                      <Select value={s.tax.base} onChange={(v) => set('tax', { ...s.tax, base: v })} options={[{ value: 'fee_and_costs', label: 'Fee and costs' }, { value: 'fee_only', label: 'Fee only' }]} />
                    </Field>
                  </div>
                </SettingCard>
              </div>
              <div className="g3">
                <SettingCard k="guarantee_months" title="Guarantee" value={Number(s.guarantee_months)}>
                  <Field label="Months after arrival"><input type="number" value={s.guarantee_months} onChange={(e) => set('guarantee_months', e.target.value)} /></Field>
                </SettingCard>
                <SettingCard k="payment_terms_days" title="Payment terms" value={Number(s.payment_terms_days)}>
                  <Field label="Days to pay an invoice"><input type="number" value={s.payment_terms_days} onChange={(e) => set('payment_terms_days', e.target.value)} /></Field>
                </SettingCard>
                <SettingCard k="fiscal_year_start" title="Financial year" value={s.fiscal_year_start ?? '01-01'}>
                  <Field label="Starts on (MM-DD)" hint="Reports start here by default. Ethiopia's year usually starts on 07-08."><input value={s.fiscal_year_start ?? '01-01'} maxLength={5} placeholder="01-01" onChange={(e) => set('fiscal_year_start', e.target.value)} /></Field>
                </SettingCard>
                <SettingCard k="refund_ledger_code" title="Refunds" value={s.refund_ledger_code}>
                  <Field label="Refund ledger">
                    <Select value={s.refund_ledger_code} onChange={(v) => set('refund_ledger_code', v)} options={(ledgers.data ?? []).filter((l) => l.type === 'expense').map((l) => ({ value: l.code, label: `${l.code} · ${l.name}` }))} />
                  </Field>
                </SettingCard>
              </div>
              <div className="g2 items-start">
                <SettingCard k="expiry_alerts" title="Expiry alerts (days before)" value={Object.fromEntries(Object.entries(s.expiry_alerts).map(([k, v]) => [k, Number(v)]))}>
                  <div className="fg">
                    {Object.keys(s.expiry_alerts).map((k) => (
                      <Field key={k} label={label(k)}><input type="number" value={s.expiry_alerts[k]} onChange={(e) => set('expiry_alerts', { ...s.expiry_alerts, [k]: e.target.value })} /></Field>
                    ))}
                  </div>
                </SettingCard>
                <SettingCard k="retention" title="Data retention" value={{ rejected_candidates_months: s.retention.rejected_candidates_months ? Number(s.retention.rejected_candidates_months) : null, closed_placements_years: s.retention.closed_placements_years ? Number(s.retention.closed_placements_years) : null }}>
                  <div className="fg">
                    <Field label="Delete rejected candidates after (months)" hint="Empty = keep"><input type="number" value={s.retention.rejected_candidates_months ?? ''} onChange={(e) => set('retention', { ...s.retention, rejected_candidates_months: e.target.value || null })} /></Field>
                    <Field label="Archive closed placements after (years)" hint="Empty = keep"><input type="number" value={s.retention.closed_placements_years ?? ''} onChange={(e) => set('retention', { ...s.retention, closed_placements_years: e.target.value || null })} /></Field>
                  </div>
                </SettingCard>
              </div>
              <Rates />
              <Templates />
            </>
          )
        }
      </Loading>
    </div>
  );
}

function Rates() {
  const q = useQ<Array<{ id: string; quoteCurrency: string; rate: string; effectiveOn: string; source: string }>>(['rates'], '/exchange-rates');
  const s = useQ<any>(['settings'], '/settings');
  const [v, setV] = useState({ quoteCurrency: 'ETB', rate: '', effectiveOn: today() });
  const { can } = useAuth();
  const toast = useToast();
  const auto: { enabled: boolean; currencies: string[] } = s.data?.fx_auto ?? { enabled: true, currencies: ['ETB'] };
  const m = useM(() => post('/exchange-rates', v), { ok: 'Rate saved. It will not be overwritten by the automatic update.', onDone: () => (setV({ ...v, rate: '' }), q.refetch()) });
  const refresh = useM(() => post<{ ok: boolean; source: string | null; saved: Array<{ currency: string; rate: string; kept?: string }>; missing: string[]; error?: string }>('/exchange-rates/refresh'), {
    onDone: (r) => {
      if (!r.ok) toast(`Could not get rates: ${r.error}`, 'err');
      else toast(`Updated from ${r.source}: ${r.saved.map((x) => `${x.currency} ${Number(x.rate).toFixed(2)}${x.kept ? ' (manual kept)' : ''}`).join(', ')}`);
      q.refetch();
    },
  });
  const setAuto = useM((val: { enabled: boolean; currencies: string[] }) => put('/settings/fx_auto', { value: val }), { ok: 'Saved', invalidate: [['settings']] });
  const edit = can('settings', 'edit');
  const latest = (q.data ?? []).find((r) => r.quoteCurrency === 'ETB');
  return (
    <Card
      title="Exchange rates (units per 1 USD)"
      actions={edit && <Btn small kind="c" icon="refresh" busy={refresh.isPending} onClick={() => refresh.mutate(undefined)}>Update now</Btn>}
    >
      <div className="toolbar" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
        <label className="check">
          <input type="checkbox" disabled={!edit} checked={auto.enabled} onChange={(e) => setAuto.mutate({ ...auto, enabled: e.target.checked })} />
          Update automatically every day (07:30 and 13:30 Addis time)
        </label>
        <span className="mut" style={{ fontSize: 12.5 }}>
          {latest ? `USD/ETB ${Number(latest.rate).toFixed(2)} on ${date(latest.effectiveOn)} · ${!latest.source || latest.source === 'manual' ? 'entered by staff' : 'automatic'}` : 'No ETB rate yet'}
        </span>
      </div>
      {auto.enabled && (
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <span className="mut">Currencies:</span>
          {['ETB', 'AED', 'KWD', 'SAR', 'QAR', 'OMR', 'BHD', 'JOD', 'EUR'].map((c) => (
            <label key={c} className={`check chip ${auto.currencies.includes(c) ? 'on' : ''}`}>
              <input type="checkbox" disabled={!edit} checked={auto.currencies.includes(c)} onChange={(e) => setAuto.mutate({ ...auto, currencies: e.target.checked ? [...auto.currencies, c] : auto.currencies.filter((x) => x !== c) })} />
              {c}
            </label>
          ))}
        </div>
      )}
      <p className="mut" style={{ fontSize: 12.5, marginBottom: 10 }}>
        Rates come from free public market feeds (open.er-api.com, with currency-api as backup). A rate you type in below always wins for that day, for example the bank's own rate.
      </p>
      {edit && (
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <Select className="inp" value={v.quoteCurrency} onChange={(c) => setV({ ...v, quoteCurrency: c })} aria-label="Currency" options={['ETB', 'AED', 'KWD', 'SAR', 'QAR'].map((c) => ({ value: c, label: c }))} />
          <input className="inp" inputMode="decimal" placeholder="Rate" value={v.rate} onChange={(e) => setV({ ...v, rate: e.target.value })} />
          <DateInput className="inp" value={v.effectiveOn} onChange={(e) => setV({ ...v, effectiveOn: e.target.value })} />
          <Btn kind="p" small busy={m.isPending} disabled={!v.rate} onClick={() => m.mutate(undefined)}>Add rate</Btn>
        </div>
      )}
      <Paged items={(q.data ?? [])} size={10}>
        {(rows) => (
          <div className="tw">
            <table>
              <thead><tr><th>Currency</th><th className="r">Rate</th><th>Effective</th><th>Source</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>USD/{r.quoteCurrency}</td>
                    <td className="r">{Number(r.rate).toFixed(4)}</td>
                    <td>{date(r.effectiveOn)}</td>
                    <td>{!r.source || r.source === 'manual' ? <span className="pill vi">Manual</span> : <span className="pill in">Auto · {r.source.replace('auto:', '')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Paged>
    </Card>
  );
}

function Templates() {
  const q = useQ<Array<{ code: string; name: string; audience: string; channel: string; requiresApproval: boolean; isActive: boolean }>>(['templates'], '/notification-templates');
  const { can } = useAuth();
  const m = useM((v: { code: string; body: Record<string, boolean> }) => patch(`/notification-templates/${v.code}`, v.body), { ok: 'Saved', onDone: () => q.refetch() });
  return (
    <Card title="Messages" actions={<span className="mut">Choose which messages need staff approval before sending</span>}>
      {(q.data ?? []).length === 0 ? <Empty title="No message templates" /> : (
        <div className="tw">
          <table>
            <thead><tr><th>Message</th><th>To</th><th>Channel</th><th>Needs approval</th><th>Active</th></tr></thead>
            <tbody>
              {q.data!.map((t) => (
                <tr key={t.code}>
                  <td>{t.name}</td><td>{label(t.audience)}</td><td>{label(t.channel)}</td>
                  <td><input type="checkbox" disabled={!can('settings', 'edit')} checked={t.requiresApproval} onChange={(e) => m.mutate({ code: t.code, body: { requiresApproval: e.target.checked } })} aria-label="Needs approval" /></td>
                  <td><input type="checkbox" disabled={!can('settings', 'edit')} checked={t.isActive} onChange={(e) => m.mutate({ code: t.code, body: { isActive: e.target.checked } })} aria-label="Active" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function Lists() {
  const countries = useQ<Country[]>(['countries'], '/countries');
  const skills = useQ<Array<{ id: string; name: string }>>(['skills'], '/skills');
  const [c, setC] = useState({ name: '', iso2: '' });
  const [sk, setSk] = useState('');
  const { can } = useAuth();
  const ref = useEnter(countries.data);
  const addC = useM(() => post('/countries', { ...c, isDestination: true }), { ok: 'Country added', onDone: () => (setC({ name: '', iso2: '' }), countries.refetch()) });
  const patchC = useM((v: { id: string; body: Record<string, boolean> }) => patch(`/countries/${v.id}`, v.body), { ok: 'Saved', onDone: () => countries.refetch() });
  const addS = useM(() => post('/skills', { name: sk }), { ok: 'Skill added', onDone: () => (setSk(''), skills.refetch()) });
  const delS = useM((id: string) => del(`/skills/${id}`), { ok: 'Skill removed from the list', onDone: () => skills.refetch() });
  const edit = can('settings', 'edit');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Countries and skills" sub="Only destination countries appear in the publish and client dropdowns." />
      <div className="g2">
        <Card title="Countries">
          {edit && (
            <div className="toolbar" style={{ marginBottom: 12 }}>
              <input className="inp" placeholder="Country name" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
              <input className="inp" style={{ minWidth: 80, width: 80 }} placeholder="Code" maxLength={2} value={c.iso2} onChange={(e) => setC({ ...c, iso2: e.target.value.toUpperCase() })} />
              {c.iso2.length === 2 && <Flag iso={c.iso2} size="lg" title={c.iso2} />}
              <Btn small kind="p" busy={addC.isPending} disabled={!c.name || c.iso2.length !== 2} onClick={() => addC.mutate(undefined)}>Add</Btn>
            </div>
          )}
          <Paged items={(countries.data ?? [])} size={25}>
            {(rows) => (
              <div className="tw">
                <table>
                  <thead><tr><th>Country</th><th>Destination</th><th>Active</th></tr></thead>
                  <tbody>
                    {rows.map((x) => (
                      <tr key={x.id}>
                        <td><span className="cty"><Flag iso={x.iso2} />{x.name} <span className="mut">{x.iso2}</span></span></td>
                        <td><input type="checkbox" disabled={!edit} checked={x.isDestination} onChange={(e) => patchC.mutate({ id: x.id, body: { isDestination: e.target.checked } })} aria-label="Destination" /></td>
                        <td><input type="checkbox" disabled={!edit} checked={x.isActive} onChange={(e) => patchC.mutate({ id: x.id, body: { isActive: e.target.checked } })} aria-label="Active" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Paged>
        </Card>
        <Card title="Skills">
          {edit && (
            <div className="toolbar" style={{ marginBottom: 12 }}>
              <input className="inp" placeholder="New skill" value={sk} onChange={(e) => setSk(e.target.value)} />
              <Btn small kind="p" busy={addS.isPending} disabled={!sk.trim()} onClick={() => addS.mutate(undefined)}>Add</Btn>
            </div>
          )}
          <div className="toolbar">
            {(skills.data ?? []).map((s) => (
              <span key={s.id} className="chip">
                {s.name}
                {edit && <button className="btn ghost sm" style={{ minHeight: 20, padding: 0 }} aria-label={`Remove ${s.name}`} onClick={() => delS.mutate(s.id)}>×</button>}
              </span>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

const MODULES = ['candidates', 'lmis', 'costs', 'invoices', 'accounting', 'clients', 'agents', 'users', 'settings', 'reports'];
const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve'] as const;

export function UsersRoles() {
  const users = useQ<any[]>(['staff-users'], '/admin/users');
  const roles = useQ<any[]>(['roles'], '/admin/roles');
  const [modal, setModal] = useState<'' | 'user' | 'role'>('');
  const [edit, setEdit] = useState<any>(null);
  const [matrix, setMatrix] = useState<any>(null);
  const [temp, setTemp] = useState<{ who: string; password: string } | null>(null);
  const { can, user: me } = useAuth();
  const ref = useEnter(users.data);
  const reset = useM((u: any) => post<{ temporaryPassword: string }>(`/admin/users/${u.id}/reset-password`).then((r) => ({ ...r, who: u.username })), { onDone: (r) => setTemp({ who: r.who, password: r.temporaryPassword }) });
  const staffRoles = (roles.data ?? []).filter((r) => r.scope === 'staff');
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Users and roles" sub="Staff accounts and what each role may do.">
        {can('users', 'create') && <Btn kind="p" icon="plus" onClick={() => setModal('user')}>Add staff</Btn>}
        {can('users', 'create') && <Btn kind="s" icon="plus" onClick={() => setModal('role')}>New role</Btn>}
      </PageHead>
      <Card flat title="Staff">
        <Loading q={users}>
          {() => (
            <Paged items={users.data!} size={25}>
              {(rows) => (
                <div className="tw">
                  <table>
                    <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {rows.map((u) => (
                        <tr key={u.id}>
                          <td><b>{u.fullName}</b><div className="mut" style={{ fontSize: 12 }}>{u.email ?? ''}</div></td>
                          <td>{u.username}</td><td>{u.roleName}</td><td>{u.lastLoginAt ? dateTime(u.lastLoginAt) : 'Never'}</td><td><Pill s={u.status} /></td>
                          <td>
                            {can('users', 'edit') && (
                              <div className="acts">
                                <Btn small kind="ghost" onClick={() => setEdit(u)}>Edit</Btn>
                                {u.id !== me?.id && <Btn small kind="ghost" onClick={() => reset.mutate(u)}>Reset password</Btn>}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Paged>
          )}
        </Loading>
      </Card>
      <Card title="Roles">
        <div className="cg">
          {(roles.data ?? []).map((r) => (
            <div key={r.id} className="card" style={{ padding: 16 }}>
              <b>{r.name}</b> <span className={`pill ${r.scope === 'staff' ? 'in' : 'vi'}`}>{r.scope}</span>
              <p className="mut" style={{ fontSize: 12.5, margin: '6px 0' }}>{r.description}</p>
              <div className="mut" style={{ fontSize: 12 }}>{r.users} users</div>
              {r.scope === 'staff' && r.code !== 'super_admin' && can('users', 'edit') && <Btn small kind="s" className="mt-2" onClick={() => setMatrix(r)}>Permissions</Btn>}
            </div>
          ))}
        </div>
      </Card>
      {modal === 'user' && <StaffModal roles={staffRoles} onClose={() => setModal('')} onDone={(r) => (setModal(''), users.refetch(), setTemp({ who: r.username, password: r.temporaryPassword }))} />}
      {edit && <StaffModal roles={staffRoles} u={edit} onClose={() => setEdit(null)} onDone={() => (setEdit(null), users.refetch())} />}
      {modal === 'role' && <RoleModal roles={staffRoles} onClose={() => setModal('')} onDone={() => (setModal(''), roles.refetch())} />}
      {matrix && <Matrix role={matrix} onClose={() => setMatrix(null)} onDone={() => (setMatrix(null), roles.refetch())} />}
      {temp && <TempPassword {...temp} onClose={() => setTemp(null)} />}
    </div>
  );
}

function StaffModal({ roles, u, onClose, onDone }: { roles: any[]; u?: any; onClose: () => void; onDone: (r: any) => void }) {
  const [v, setV] = useState({ username: u?.username ?? '', fullName: u?.fullName ?? '', email: u?.email ?? '', phone: u?.phone ?? '', roleId: u?.roleId ?? '', status: u?.status ?? 'active' });
  const m = useM(() => (u ? patch(`/admin/users/${u.id}`, { fullName: v.fullName, email: v.email || null, phone: v.phone || null, roleId: v.roleId, status: v.status }) : post('/admin/users', { username: v.username, fullName: v.fullName, email: v.email || null, phone: v.phone || null, roleId: v.roleId })), { ok: 'Saved', onDone });
  return (
    <Modal title={u ? `Edit ${u.fullName}` : 'Add staff member'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        {!u && <Field label="Username"><input value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} autoCapitalize="none" /></Field>}
        <Field label="Full name"><input value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></Field>
        <Field label="Email"><input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Phone"><input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
        <Field label="Role"><Select value={v.roleId} onChange={(x) => setV({ ...v, roleId: x })} options={roles.map((r) => ({ value: r.id, label: r.name }))} placeholder="Choose" /></Field>
        {u && <Field label="Status"><Select value={v.status} onChange={(x) => setV({ ...v, status: x })} options={[{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} /></Field>}
      </div>
    </Modal>
  );
}

function RoleModal({ roles, onClose, onDone }: { roles: any[]; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ name: '', description: '', copyFromId: '' });
  const m = useM(() => post('/admin/roles', { name: v.name, description: v.description || null, copyFromId: v.copyFromId || undefined }), { ok: 'Role created', onDone });
  return (
    <Modal title="New staff role" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Create</Btn>}>
      <Field label="Name"><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label="Description"><input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
      <Field label="Copy permissions from"><Select value={v.copyFromId} onChange={(x) => setV({ ...v, copyFromId: x })} options={roles.filter((r) => r.code !== 'super_admin').map((r) => ({ value: r.id, label: r.name }))} placeholder="Start empty" /></Field>
    </Modal>
  );
}

function Matrix({ role, onClose, onDone }: { role: any; onClose: () => void; onDone: () => void }) {
  const [p, setP] = useState<Record<string, Record<string, boolean>>>(() => Object.fromEntries(MODULES.map((m) => [m, { view: false, create: false, edit: false, delete: false, approve: false, ...(role.permissions[m] ?? {}) }])));
  const body = Object.fromEntries(Object.entries(p).filter(([, f]) => Object.values(f).some(Boolean)));
  const m = useM(() => put(`/admin/roles/${role.id}/permissions`, body), { ok: 'Permissions saved', onDone });
  return (
    <Modal wide title={`${role.name}: permissions`} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="tw">
        <table>
          <thead><tr><th>Module</th>{ACTIONS.map((a) => <th key={a}>{label(a)}</th>)}</tr></thead>
          <tbody>
            {MODULES.map((mod) => (
              <tr key={mod}>
                <td>{label(mod)}</td>
                {ACTIONS.map((a) => (
                  <td key={a}><input type="checkbox" checked={p[mod][a]} onChange={(e) => setP({ ...p, [mod]: { ...p[mod], [a]: e.target.checked, ...(a !== 'view' && e.target.checked ? { view: true } : {}) } })} aria-label={`${mod} ${a}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mut">Approve means publish candidates, post and reverse vouchers, or release candidates, depending on the module.</p>
    </Modal>
  );
}

export function Periods() {
  const q = useQ<Array<{ id: string; name: string; startsOn: string; endsOn: string; isClosed: boolean; closedAt: string | null }>>(['periods'], '/accounting/periods');
  const [v, setV] = useState({ name: '', startsOn: '', endsOn: '' });
  const { can } = useAuth();
  const add = useM(() => post('/accounting/periods', v), { ok: 'Period added', onDone: () => (setV({ name: '', startsOn: '', endsOn: '' }), q.refetch()) });
  const toggle = useM((x: { id: string; close: boolean }) => post(`/accounting/periods/${x.id}/${x.close ? 'close' : 'reopen'}`), { ok: 'Saved', onDone: () => q.refetch() });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Accounting periods" sub="Close a period to stop any posting dated inside it." />
      {can('accounting', 'approve') && (
        <Card title="Add a period">
          <div className="fg">
            <Field label="Name"><input placeholder="2026-11" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
            <Field label="Starts"><DateInput value={v.startsOn} onChange={(e) => setV({ ...v, startsOn: e.target.value })} /></Field>
            <Field label="Ends"><DateInput value={v.endsOn} onChange={(e) => setV({ ...v, endsOn: e.target.value })} /></Field>
            <div style={{ alignSelf: 'end' }}><Btn kind="p" busy={add.isPending} disabled={!v.name || !v.startsOn || !v.endsOn} onClick={() => add.mutate(undefined)}>Add</Btn></div>
          </div>
        </Card>
      )}
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? <Empty icon="clock" title="No periods defined" /> : (
              <Paged items={q.data!} size={12}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Period</th><th>From</th><th>To</th><th>Status</th><th /></tr></thead>
                      <tbody>
                        {rows.map((p) => (
                          <tr key={p.id}>
                            <td><b>{p.name}</b></td><td>{date(p.startsOn)}</td><td>{date(p.endsOn)}</td><td><Pill s={p.isClosed ? 'void' : 'active'}>{p.isClosed ? 'Closed' : 'Open'}</Pill></td>
                            <td>{can('accounting', 'approve') && <Btn small kind={p.isClosed ? 's' : 'd'} onClick={() => toggle.mutate({ id: p.id, close: !p.isClosed })}>{p.isClosed ? 'Reopen' : 'Close'}</Btn>}</td>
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

// ---------- editing locks ----------

const LOCK_ITEMS: Array<{ k: 'voucher' | 'invoice' | 'bill' | 'cost'; name: string; hint: string }> = [
  { k: 'voucher', name: 'Vouchers', hint: 'Receipts, payments, contra and journals' },
  { k: 'invoice', name: 'Invoices', hint: 'Candidate and general invoices' },
  { k: 'bill', name: 'Bills', hint: 'Vendor bills' },
  { k: 'cost', name: 'Candidate costs', hint: 'Costs recorded on a placement' },
];

/** How many days staff may edit or delete an accounting item after creating it. The admin is never locked. */
export function EditLocks() {
  const q = useQ<Record<string, number | null>>(['lock-settings'], '/accounting/lock-settings');
  const { user, can } = useAuth();
  const [v, setV] = useState<Record<string, { on: boolean; days: string }> | null>(null);
  useEffect(() => {
    if (q.data) setV(Object.fromEntries(LOCK_ITEMS.map((i) => [i.k, { on: q.data![i.k] !== null && q.data![i.k] !== undefined, days: String(q.data![i.k] ?? 2) }])));
  }, [q.data]);
  const value = v ? Object.fromEntries(LOCK_ITEMS.map((i) => [i.k, v[i.k].on ? Number(v[i.k].days) : null])) : null;
  const valid = v ? LOCK_ITEMS.every((i) => !v[i.k].on || (/^\d+$/.test(v[i.k].days) && Number(v[i.k].days) >= 0 && Number(v[i.k].days) <= 365)) : false;
  const m = useM(() => put('/settings/edit_lock', { value }), { ok: 'Editing locks saved', invalidate: [['lock-settings'], ['controls']] });
  const admin = user?.role.code === 'super_admin';
  const ref = useEnter(Boolean(v));
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Editing locks" sub="After these days staff cannot edit or delete the item. Only an admin can allow editing again, item by item." />
      <Loading q={q}>
        {() =>
          !v ? null : (
            <Card
              title="Lock after"
              actions={admin && can('settings', 'edit') && <Btn small kind="p" busy={m.isPending} disabled={!valid} onClick={() => m.mutate(undefined)}>Save</Btn>}
            >
              {!admin && <p className="mut" style={{ marginTop: 0 }}>Only the admin can change these.</p>}
              <div className="tw">
                <table>
                  <thead><tr><th>Item</th><th>Lock</th><th>Days after creation</th></tr></thead>
                  <tbody>
                    {LOCK_ITEMS.map((i) => (
                      <tr key={i.k}>
                        <td><b>{i.name}</b><div className="mut" style={{ fontSize: 12 }}>{i.hint}</div></td>
                        <td>
                          <label className="check">
                            <input type="checkbox" disabled={!admin} checked={v[i.k].on} onChange={(e) => setV({ ...v, [i.k]: { ...v[i.k], on: e.target.checked } })} /> {v[i.k].on ? 'On' : 'Never locks'}
                          </label>
                        </td>
                        <td>
                          <input className="inp" style={{ width: 110 }} inputMode="numeric" aria-label={`${i.name} lock days`} disabled={!admin || !v[i.k].on} value={v[i.k].days} onChange={(e) => setV({ ...v, [i.k]: { ...v[i.k], days: e.target.value } })} />
                          <span className="mut"> days</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mut" style={{ fontSize: 13, marginBottom: 0 }}>0 days locks an item for staff as soon as it is created. To let staff change a locked item, open it and choose “Allow editing”.</p>
            </Card>
          )
        }
      </Loading>
    </div>
  );
}
