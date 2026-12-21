import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Avatar, FileDrop, LogoImg } from '../../components/files';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Kpi, Loading, Modal, PageHead, Paged, Pill, Select, useEnter, useM, useQ, useToast, DateInput, usePagedQ } from '../../components/ui';
import { CountryName, Flag } from '../../components/flag';
import { fileUrl, patch, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, dateTime, grad, initials, label, money } from '../../lib/format';
import type { Country } from './candidateNew';

interface Org {
  id: string;
  name: string;
  shortName: string;
  code: string;
  status: string;
  country: string;
  countryIso: string | null;
  guaranteeMonths: number | null;
  taxRate: string | null;
  partners: number;
  logoFileId: string | null;
  logoUrl: string | null;
  stats: { selected: number; inProcess: number; departed: number; outstanding: string; invoiced: string; received: string };
}

/** Shows a newly issued one-time password once, so staff can pass it to the user. */
export function TempPassword({ who, password, onClose }: { who: string; password: string; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal title="Temporary password" onClose={onClose} footer={<Btn kind="p" onClick={onClose}>Done</Btn>}>
      <p>
        Give this one-time password to <b>{who}</b>. It is shown only now; they must change it at first sign-in.
      </p>
      <div className="toolbar">
        <code style={{ fontSize: 18, fontWeight: 700, background: 'var(--info-soft)', color: 'var(--info)', padding: '10px 16px', borderRadius: 12, letterSpacing: 1 }}>{password}</code>
        <Btn small kind="s" onClick={() => navigator.clipboard.writeText(password).then(() => toast('Copied'))}>
          Copy
        </Btn>
      </div>
    </Modal>
  );
}

export function Clients() {
  const { q, pager } = usePagedQ<Org>(['organisations'], '/organisations', {}, 25);
  const [add, setAdd] = useState(false);
  const [temp, setTemp] = useState<{ who: string; password: string } | null>(null);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data?.items);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Clients" sub="Recruitment agencies abroad, their partners and their users.">
        {can('clients', 'create') && (
          <Btn kind="p" icon="plus" onClick={() => setAdd(true)}>
            Add organisation
          </Btn>
        )}
      </PageHead>
      <Loading q={q}>
        {() =>
          q.data!.total === 0 ? (
            <Card>
              <Empty icon="building" title="No clients yet" />
            </Card>
          ) : (
            <>
            <div className="cg">
              {q.data!.items.map((o) => (
                <div key={o.id} className="card" data-a style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => nav(`/staff/clients/${o.id}`)}>
                  <div className="who">
                    {o.logoFileId ? (
                      <span className="av lg org-logo"><LogoImg src={o.logoUrl} fileId={o.logoFileId} alt="" fallback={o.shortName.slice(0, 2).toUpperCase()} /></span>
                    ) : (
                      <span className="av lg bg-g">{o.shortName.slice(0, 2).toUpperCase()}</span>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <b>{o.name}</b>
                      <small>
                        {o.code} · <CountryName iso={o.countryIso} name={o.country} />
                      </small>
                    </div>
                  </div>
                  <div className="toolbar" style={{ gap: 6 }}>
                    <Pill s={o.status} />
                    <span className="pill in">{o.partners} partners</span>
                  </div>
                  <div className="kv" style={{ gridTemplateColumns: '1fr auto' }}>
                    <span>In process</span>
                    <b>{o.stats.inProcess}</b>
                    <span>Departed</span>
                    <b>{o.stats.departed}</b>
                    {can('invoices') && (
                      <>
                        <span>Total invoiced</span>
                        <b>{money(o.stats.invoiced)}</b>
                        <span>Total received</span>
                        <b>{money(o.stats.received)}</b>
                      </>
                    )}
                    <span>Outstanding</span>
                    <b>{money(o.stats.outstanding)}</b>
                  </div>
                </div>
              ))}
            </div>
            {pager}
            </>
          )
        }
      </Loading>
      {add && <OrgModal onClose={() => setAdd(false)} onDone={(r) => (setAdd(false), q.refetch(), r.admin && setTemp({ who: r.admin.username, password: r.admin.temporaryPassword }))} />}
      {temp && <TempPassword {...temp} onClose={() => setTemp(null)} />}
    </div>
  );
}

function OrgModal({ org, onClose, onDone }: { org?: Record<string, any>; onClose: () => void; onDone: (r: any) => void }) {
  const countries = useQ<Country[]>(['countries'], '/countries');
  const [v, setV] = useState({
    name: org?.name ?? '',
    shortName: org?.shortName ?? '',
    countryId: org?.countryId ?? '',
    guaranteeMonths: org?.guaranteeMonths ?? '',
    paymentTermsDays: org?.paymentTermsDays ?? '',
    taxRate: org?.taxRate ?? '',
    taxExempt: Boolean(org?.taxExempt),
    contactName: org?.contactName ?? '',
    contactPhone: org?.contactPhone ?? '',
    contactEmail: org?.contactEmail ?? '',
    adminUsername: '',
    adminName: '',
    logoFileId: (org?.logoFileId as string | null) ?? null,
    logoUrl: (org?.logoUrl as string | null) ?? null,
  });
  const toast = useToast();
  const num = (x: string | number) => (x === '' || x === null ? null : Number(x));
  const body = {
    name: v.name,
    shortName: v.shortName || undefined,
    guaranteeMonths: num(v.guaranteeMonths),
    paymentTermsDays: num(v.paymentTermsDays),
    taxRate: num(v.taxRate),
    taxExempt: v.taxExempt,
    contactName: v.contactName || null,
    contactPhone: v.contactPhone || null,
    contactEmail: v.contactEmail || null,
    // Only send the logo when it was added or changed (null removes it).
    ...(v.logoFileId !== ((org?.logoFileId as string | null) ?? null) ? { logoFileId: v.logoFileId } : {}),
  };
  const m = useM(() => (org ? patch(`/organisations/${org.id}`, body) : post('/organisations', { ...body, countryId: v.countryId, admin: { username: v.adminUsername, fullName: v.adminName } })), { ok: org ? 'Saved' : 'Organisation created', onDone });
  const s = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <Modal wide title={org ? `Edit ${org.shortName}` : 'Add organisation'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Legal name">
          <input value={v.name} onChange={s('name')} />
        </Field>
        <Field label="Short name">
          <input value={v.shortName} onChange={s('shortName')} />
        </Field>
        {!org && (
          <Field label="Country">
            <Select value={v.countryId} onChange={(x) => setV({ ...v, countryId: x })} options={(countries.data ?? []).filter((c) => c.isDestination).map((c) => ({ value: c.id, label: c.name, icon: <Flag iso={c.iso2} /> }))} placeholder="Destination" />
          </Field>
        )}
        <Field label="Guarantee (months)" hint="Empty = company default">
          <input type="number" value={v.guaranteeMonths} onChange={s('guaranteeMonths')} />
        </Field>
        <Field label="Payment terms (days)" hint="Empty = company default">
          <input type="number" value={v.paymentTermsDays} onChange={s('paymentTermsDays')} />
        </Field>
        <Field label="Tax rate %" hint="Empty = company default">
          <input inputMode="decimal" value={v.taxRate} onChange={s('taxRate')} />
        </Field>
        <Field label="Tax">
          <label className="check" style={{ height: 44 }}>
            <input type="checkbox" checked={v.taxExempt} onChange={s('taxExempt')} /> Tax exempt
          </label>
        </Field>
        <Field label="Contact name">
          <input value={v.contactName} onChange={s('contactName')} />
        </Field>
        <Field label="Contact phone">
          <input value={v.contactPhone} onChange={s('contactPhone')} />
        </Field>
        <Field label="Contact email">
          <input type="email" value={v.contactEmail} onChange={s('contactEmail')} />
        </Field>
      </div>
      <b>Logo (optional)</b>
      <p className="mut" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>Shown on the client card and used on their CVs until the client uploads their own.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
        {v.logoFileId && (
          <div className="logo-prev">
            <LogoImg src={v.logoUrl} fileId={v.logoFileId} alt="Organisation logo" fallback={<Icon n="image" />} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>Organisation logo</b>
              <div className="mut" style={{ fontSize: 12.5 }}>{org ? 'Save to apply changes.' : 'Added when you save.'}</div>
            </div>
            <Btn small kind="ghost" icon="trash" onClick={() => setV({ ...v, logoFileId: null, logoUrl: null })}>Remove</Btn>
          </div>
        )}
        <FileDrop
          kind="logo"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          label={v.logoFileId ? 'Replace logo' : 'Upload logo'}
          hint="PNG or SVG, transparent background"
          onUploaded={async (id) => {
            try {
              const url = await fileUrl(id);
              setV((x) => ({ ...x, logoFileId: id, logoUrl: url }));
            } catch (e) {
              toast((e as Error).message, 'err');
            }
          }}
        />
      </div>
      {!org && (
        <>
          <b>Organisation admin login</b>
          <div className="fg">
            <Field label="Username">
              <input value={v.adminUsername} onChange={s('adminUsername')} autoCapitalize="none" />
            </Field>
            <Field label="Full name">
              <input value={v.adminName} onChange={s('adminName')} />
            </Field>
          </div>
        </>
      )}
    </Modal>
  );
}

export function ClientDetail() {
  const { id } = useParams();
  const q = useQ<any>(['organisation', id], `/organisations/${id}`);
  const { can } = useAuth();
  const [modal, setModal] = useState<'' | 'edit' | 'partner' | 'user'>('');
  const [editUser, setEditUser] = useState<any>(null);
  const [temp, setTemp] = useState<{ who: string; password: string } | null>(null);
  const nav = useNavigate();
  const ref = useEnter(q.data?.id);
  const reload = () => q.refetch();
  const status = useM((v: { id: string; status: string }) => patch(`/client-users/${v.id}`, { status: v.status }), { ok: 'Saved', onDone: reload });
  const reset = useM((u: { id: string; username: string }) => post<{ temporaryPassword: string }>(`/admin/users/${u.id}/reset-password`).then((r) => ({ ...r, username: u.username })), { onDone: (r) => setTemp({ who: r.username, password: r.temporaryPassword }) });
  const pstatus = useM((v: { id: string; status: string }) => patch(`/partners/${v.id}`, { status: v.status }), { ok: 'Partner updated', onDone: reload });
  // Narrow right-hand column: details on top, actions on their own row underneath.
  const userRow = (u: any) => (
    <div key={u.id} className="urow">
      <div className="urow-top">
        <span className={`av sm ${grad(u.fullName)}`}>{initials(u.fullName)}</span>
        <div className="urow-who">
          <b>{u.fullName}</b>
          <div className="mut">
            {u.username} · {u.roleName}
            {u.partnerName ? ` · ${u.partnerName}` : ''}
          </div>
          <div className="mut">Last sign-in {u.lastLoginAt ? dateTime(u.lastLoginAt) : 'never'}</div>
        </div>
        <Pill s={u.status} />
      </div>
      {can('clients', 'edit') && (
        <div className="urow-acts">
          <Btn small kind="s" icon="edit" onClick={() => setEditUser(u)}>
            Edit
          </Btn>
          <Btn small kind="ghost" icon="lock" onClick={() => reset.mutate({ id: u.id, username: u.username })}>
            Reset password
          </Btn>
          <Btn small kind="ghost" onClick={() => status.mutate({ id: u.id, status: u.status === 'suspended' ? 'active' : 'suspended' })}>
            {u.status === 'suspended' ? 'Activate' : 'Suspend'}
          </Btn>
        </div>
      )}
    </div>
  );
  return (
    <Loading q={q}>
      {() => {
        const o = q.data;
        // Everyone who can sign in for this client: organisation level first, then each partner office.
        const allUsers = [...o.users, ...o.partners.flatMap((p: any) => p.users.map((u: any) => ({ ...u, partnerName: p.name })))];
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="crumb" data-a>
              <Link to="/staff/clients">Clients</Link> / {o.shortName}
            </div>
            {o.shownLogoFileId && (
              <div className="org-logo-lg" data-a>
                <LogoImg src={o.logoUrl} fileId={o.shownLogoFileId} alt={`${o.shortName} logo`} />
              </div>
            )}
            <PageHead title={o.name} sub={<span className="cty">{o.code} · <CountryName iso={o.countryIso} name={o.country} />{o.taxExempt ? ' · tax exempt' : o.taxRate ? ` · tax ${o.taxRate}%` : ''}</span>}>
              {can('clients', 'edit') && <Btn icon="edit" onClick={() => setModal('edit')}>Edit</Btn>}
              {can('clients', 'create') && <Btn kind="p" icon="plus" onClick={() => setModal('partner')}>Add partner</Btn>}
              {can('clients', 'create') && <Btn kind="s" icon="user" onClick={() => setModal('user')}>Add user</Btn>}
            </PageHead>
            <div className="kpis">
              <Kpi icon="clip" tone="p" value={o.stats.selected} label="Active selections" />
              <Kpi icon="plane" tone="v" value={o.stats.inProcess} label="In process" />
              <Kpi icon="check" tone="g" value={o.stats.departed} label="Departed" />
              {can('invoices') && <Kpi icon="doc" tone="c" value={money(o.stats.invoiced)} label="Total invoiced" />}
              {can('invoices') && <Kpi icon="check" tone="g" value={money(o.stats.received)} label="Total received" />}
              <Kpi icon="money" tone="a" value={money(o.stats.outstanding)} label="Outstanding" />
            </div>
            <div className="g2 client-split">
              <Card title={`Selected candidates (${o.selections.length})`}>
                {o.selections.length === 0 ? (
                  <Empty icon="clip" title="No candidates selected yet" />
                ) : (
                  <Paged items={o.selections} size={10}>
                    {(rows: any[]) => (
                <div className="tw">
                  <table>
                    <thead>
                      <tr>
                        <th>Candidate</th>
                        <th>Selected</th>
                        <th>Office</th>
                        <th>Stage</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((p: any) => (
                        <tr key={p.id} className="cl" onClick={() => nav(`/staff/processing/${p.id}`)}>
                          <td>
                            <div className="who">
                              <Avatar name={p.fullName} fileId={p.photoFileId} />
                              <div>
                                <b>{p.fullName}</b>
                                <small>
                                  {p.refNo} {p.isPrivate && <span className="pill pk">Private</span>}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{date(p.selectedAt)}</td>
                          <td>{p.partner ?? 'Organisation'}</td>
                          <td>{p.stage ?? '–'}</td>
                          <td>
                            <Pill s={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                    )}
                  </Paged>
                )}
              </Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
                <Card title={`Users (${allUsers.length})`}>
                  {allUsers.length ? <Paged items={allUsers} size={10}>{(rows) => <>{rows.map(userRow)}</>}</Paged> : <Empty title="No users" />}
                </Card>
                {o.partners.length > 0 && (
                  <Card title={`Partners (${o.partners.length})`}>
                    <Paged items={o.partners as any[]} size={10}>
                      {(rows) => (
                        <>
                          {rows.map((p: any) => (
                            <div key={p.id} className="line-it" style={{ alignItems: 'center' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <b>{p.name}</b>
                                <div className="mut" style={{ fontSize: 12 }}>{[p.office, p.city, `${p.users.length} user${p.users.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</div>
                              </div>
                              <Pill s={p.status} />
                              {can('clients', 'edit') && (
                                <Btn small kind="ghost" onClick={() => pstatus.mutate({ id: p.id, status: p.status === 'active' ? 'suspended' : 'active' })}>
                                  {p.status === 'active' ? 'Suspend' : 'Activate'}
                                </Btn>
                              )}
                            </div>
                          ))}
                        </>
                      )}
                    </Paged>
                  </Card>
                )}
              </div>
            </div>
            {modal === 'edit' && <OrgModal org={o} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'partner' && <PartnerModal orgId={o.id} onClose={() => setModal('')} onDone={(r) => (setModal(''), reload(), setTemp({ who: r.admin.username, password: r.admin.temporaryPassword }))} />}
            {modal === 'user' && <ClientUserModal orgId={o.id} partners={o.partners} onClose={() => setModal('')} onDone={(r) => (setModal(''), reload(), setTemp({ who: r.username, password: r.temporaryPassword }))} />}
            {editUser && (
              <ClientUserEditModal
                user={editUser}
                partners={o.partners}
                roles={['org_admin', 'partner_admin', 'client_staff']}
                onClose={() => setEditUser(null)}
                onDone={(r) => (setEditUser(null), reload(), r.temporaryPassword && setTemp({ who: r.username, password: r.temporaryPassword }))}
              />
            )}
            {temp && <TempPassword {...temp} onClose={() => setTemp(null)} />}
          </div>
        );
      }}
    </Loading>
  );
}

function PartnerModal({ orgId, onClose, onDone }: { orgId: string; onClose: () => void; onDone: (r: any) => void }) {
  const [v, setV] = useState({ name: '', office: '', city: '', username: '', fullName: '' });
  const m = useM(() => post(`/organisations/${orgId}/partners`, { name: v.name, office: v.office || null, city: v.city || null, admin: { username: v.username, fullName: v.fullName } }), { ok: 'Partner added', onDone });
  return (
    <Modal title="Add partner" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        {(['name', 'office', 'city'] as const).map((k) => (
          <Field key={k} label={label(k)}>
            <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <b>Partner admin login</b>
      <div className="fg">
        <Field label="Username">
          <input value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} autoCapitalize="none" />
        </Field>
        <Field label="Full name">
          <input value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

export function ClientUserModal({ orgId, partners, onClose, onDone, portal }: { orgId?: string; partners: Array<{ id: string; name: string }>; onClose: () => void; onDone: (r: any) => void; portal?: boolean }) {
  const [v, setV] = useState({ username: '', fullName: '', email: '', role: 'client_staff', partnerId: '' });
  const m = useM(() => post(portal ? '/portal/team' : `/organisations/${orgId}/users`, { ...v, email: v.email || null, partnerId: v.partnerId || null }), { ok: 'User added', onDone });
  return (
    <Modal title="Add user" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Username">
          <input value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} autoCapitalize="none" />
        </Field>
        <Field label="Full name">
          <input value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} />
        </Field>
        <Field label="Email">
          <input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select value={v.role} onChange={(x) => setV({ ...v, role: x })} options={[...(portal ? [] : [{ value: 'org_admin', label: 'Organisation admin' }]), { value: 'partner_admin', label: 'Partner admin' }, { value: 'client_staff', label: 'Client staff' }]} />
        </Field>
        {partners.length > 0 && (
          <Field label="Partner">
            <Select value={v.partnerId} onChange={(x) => setV({ ...v, partnerId: x })} options={partners.map((p) => ({ value: p.id, label: p.name }))} placeholder="Organisation level" />
          </Field>
        )}
      </div>
    </Modal>
  );
}

/**
 * Edit a client login. Careall staff (portal = false) can change everything; in the portal an organisation
 * admin can too, and a partner admin only manages staff in their own office (the API enforces it).
 */
export function ClientUserEditModal({ user, partners, portal, roles, onClose, onDone }: { user: any; partners: Array<{ id: string; name: string }>; portal?: boolean; roles: string[]; onClose: () => void; onDone: (r: { temporaryPassword: string | null; username: string }) => void }) {
  const [v, setV] = useState({ fullName: user.fullName ?? '', email: user.email ?? '', role: user.role ?? 'client_staff', partnerId: user.partnerId ?? '', status: user.status ?? 'active' });
  const path = portal ? `/portal/team/${user.id}` : `/client-users/${user.id}`;
  const body = (resetPassword = false) => ({
    fullName: v.fullName,
    email: v.email || null,
    role: v.role,
    partnerId: v.role === 'org_admin' ? null : v.partnerId || null,
    status: v.status,
    ...(resetPassword ? { resetPassword: true } : {}),
  });
  const m = useM((reset: boolean) => patch<{ temporaryPassword: string | null }>(path, body(reset)), { ok: 'Saved', onDone: (r) => onDone({ temporaryPassword: r?.temporaryPassword ?? null, username: user.username }) });
  const ROLE_LABEL: Record<string, string> = { org_admin: 'Organisation admin', partner_admin: 'Partner admin', client_staff: 'Client staff' };
  return (
    <Modal
      title={`Edit ${user.fullName}`}
      onClose={onClose}
      footer={
        <>
          <Btn kind="ghost" icon="lock" busy={m.isPending} onClick={() => m.mutate(true)}>Save and reset password</Btn>
          <Btn kind="p" busy={m.isPending} disabled={!v.fullName.trim()} onClick={() => m.mutate(false)}>Save</Btn>
        </>
      }
    >
      <p className="mut" style={{ fontSize: 12.5 }}>Username: <b>{user.username}</b> (cannot be changed)</p>
      <div className="fg">
        <Field label="Full name"><input value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></Field>
        <Field label="Email"><input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Role">
          <Select value={v.role} onChange={(x) => setV({ ...v, role: x })} options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] ?? r }))} />
        </Field>
        {v.role !== 'org_admin' && partners.length > 0 && (
          <Field label="Office (partner)">
            <Select value={v.partnerId} onChange={(x) => setV({ ...v, partnerId: x })} options={partners.map((p) => ({ value: p.id, label: p.name }))} placeholder="Organisation level" />
          </Field>
        )}
        <Field label="Status">
          <Select value={v.status} onChange={(x) => setV({ ...v, status: x })} options={[{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------- agents ----------

export function Agents() {
  const { q, pager } = usePagedQ<{ id: string; name: string; phone: string | null; region: string | null; area: string | null; photoFileId: string | null; status: string; since: string | null; people: number; candidates: number }>(['agents'], '/agents', {}, 25);
  const [add, setAdd] = useState(false);
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data?.items);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Agents" sub="Brokers who bring candidates. Recorded for tracing only; agents are not paid through the system.">
        {can('agents', 'create') && <Btn kind="p" icon="plus" onClick={() => setAdd(true)}>Add agent</Btn>}
      </PageHead>
      <Loading q={q}>
        {() =>
          q.data!.total === 0 ? (
            <Card><Empty icon="briefcase" title="No agents yet" /></Card>
          ) : (
            <>
            <div className="cg">
              {q.data!.items.map((a) => (
                <div key={a.id} className="card" data-a style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => nav(`/staff/agents/${a.id}`)}>
                  <div className="who">
                    <Avatar name={a.name} fileId={a.photoFileId} size="lg" />
                    <div>
                      <b>{a.name}</b>
                      <small>{[a.region, a.area, a.phone].filter(Boolean).join(' · ')}</small>
                    </div>
                  </div>
                  <div className="toolbar" style={{ gap: 6 }}>
                    <Pill s={a.status} />
                    <span className="pill in">{a.people} people</span>
                    <span className="pill vi">{a.candidates} candidates</span>
                  </div>
                </div>
              ))}
            </div>
            {pager}
            </>
          )
        }
      </Loading>
      {add && <AgentModal onClose={() => setAdd(false)} onDone={() => (setAdd(false), q.refetch())} />}
    </div>
  );
}

/** Ethiopian regional states and city administrations, where agents work. */
const REGIONS = ['Addis Ababa', 'Afar', 'Amhara', 'Benishangul-Gumuz', 'Central Ethiopia', 'Dire Dawa', 'Gambela', 'Harari', 'Oromia', 'Sidama', 'Somali', 'South Ethiopia', 'South West Ethiopia', 'Tigray'];

function AgentModal({ agent, onClose, onDone }: { agent?: any; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ name: agent?.name ?? '', phone: agent?.phone ?? '', region: agent?.region ?? '', area: agent?.area ?? '', since: agent?.since ?? '', notes: agent?.notes ?? '', status: agent?.status ?? 'active', photoFileId: (agent?.photoFileId as string | null) ?? null });
  const body = { name: v.name, phone: v.phone || null, region: v.region || undefined, area: v.area || null, since: v.since || undefined, notes: v.notes || null, photoFileId: v.photoFileId, ...(agent ? { status: v.status } : {}) };
  const m = useM(() => (agent ? patch(`/agents/${agent.id}`, body) : post('/agents', body)), { ok: 'Saved', onDone });
  return (
    <Modal title={agent ? 'Edit agent' : 'Add agent'} onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!v.name.trim() || !v.region} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="agent-photo">
        <Avatar name={v.name || 'Agent'} fileId={v.photoFileId} size="xl" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <FileDrop kind="photo" accept="image/jpeg,image/png,image/webp" label={v.photoFileId ? 'Replace photo' : 'Photo (optional)'} hint="JPG, PNG or WebP" image previewId={v.photoFileId} onUploaded={(id) => setV((x) => ({ ...x, photoFileId: id }))} />
          {v.photoFileId && <Btn small kind="ghost" icon="trash" onClick={() => setV((x) => ({ ...x, photoFileId: null }))}>Remove photo</Btn>}
        </div>
      </div>
      <div className="fg">
        <Field label="Name"><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Phone"><input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
        <Field label="Region">
          <Select value={v.region} onChange={(x) => setV({ ...v, region: x })} placeholder="Choose a region" options={REGIONS.map((r) => ({ value: r, label: r }))} />
        </Field>
        <Field label="Area (town or zone)"><input value={v.area} onChange={(e) => setV({ ...v, area: e.target.value })} /></Field>
        <Field label="Working with us since"><DateInput value={v.since} onChange={(e) => setV({ ...v, since: e.target.value })} /></Field>
        {agent && (
          <Field label="Status">
            <Select value={v.status} onChange={(x) => setV({ ...v, status: x })} options={['active', 'on_hold', 'suspended'].map((s) => ({ value: s, label: label(s) }))} />
          </Field>
        )}
        <Field label="Notes" span><textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export function AgentDetail() {
  const { id } = useParams();
  const q = useQ<any>(['agent', id], `/agents/${id}`);
  const [modal, setModal] = useState<'' | 'edit' | 'person'>('');
  const [person, setPerson] = useState({ fullName: '', role: 'Field agent', area: '', phone: '' });
  const { can } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data?.id);
  const addP = useM(() => post(`/agents/${id}/people`, { ...person, area: person.area || null, phone: person.phone || null }), { ok: 'Person added', onDone: () => (setModal(''), setPerson({ fullName: '', role: 'Field agent', area: '', phone: '' }), q.refetch()) });
  const toggleP = useM((p: any) => patch(`/agents/people/${p.id}`, { isActive: !p.isActive }), { ok: 'Saved', onDone: () => q.refetch() });
  return (
    <Loading q={q}>
      {() => {
        const a = q.data;
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="crumb" data-a><Link to="/staff/agents">Agents</Link> / {a.name}</div>
            <div className="agent-head">
              <Avatar name={a.name} fileId={a.photoFileId} size="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <PageHead title={a.name} sub={[a.region, a.area, a.phone, a.since ? `since ${date(a.since)}` : null].filter(Boolean).join(' · ')}>
                  {can('agents', 'edit') && <Btn icon="edit" onClick={() => setModal('edit')}>Edit</Btn>}
                  {can('agents', 'edit') && <Btn kind="p" icon="plus" onClick={() => setModal('person')}>Add person</Btn>}
                </PageHead>
              </div>
            </div>
            <div className="kpis">
              <Kpi icon="users" tone="p" value={a.stats.brought} label="Candidates brought" />
              <Kpi icon="globe" tone="c" value={a.stats.published} label="Published" />
              <Kpi icon="clip" tone="v" value={a.stats.selected} label="Selected" />
              <Kpi icon="plane" tone="g" value={a.stats.departed} label="Departed" />
            </div>
            <div className="g2">
              <Card title="People under this agent">
                {a.people.length === 0 ? <Empty title="No people recorded" /> : a.people.map((p: any) => (
                  <div key={p.id} className="line-it" style={{ alignItems: 'center' }}>
                    <span className="av sm bg-v">{p.fullName.slice(0, 1)}</span>
                    <div style={{ flex: 1 }}>
                      <b>{p.fullName}</b>
                      <div className="mut" style={{ fontSize: 12 }}>{[p.role, p.area, p.phone].filter(Boolean).join(' · ')}</div>
                    </div>
                    <Pill s={p.isActive ? 'active' : 'suspended'}>{p.isActive ? 'Active' : 'Inactive'}</Pill>
                    {can('agents', 'edit') && <Btn small kind="ghost" onClick={() => toggleP.mutate(p)}>{p.isActive ? 'Deactivate' : 'Activate'}</Btn>}
                  </div>
                ))}
              </Card>
              <Card title="Candidates">
                {a.candidates.length === 0 ? <Empty title="No candidates" /> : a.candidates.map((c: any) => (
                  <div key={c.id} className="line-it" style={{ cursor: 'pointer' }} onClick={() => nav(`/staff/candidates/${c.id}`)}>
                    <b style={{ flex: 1 }}>{c.fullName}</b>
                    <span className="mut">{c.refNo}</span>
                    {c.live ? <Pill s={c.live} /> : c.isPublished ? <Pill s="Published">Published</Pill> : <Pill s={c.profileStatus} />}
                  </div>
                ))}
              </Card>
            </div>
            {modal === 'edit' && <AgentModal agent={a} onClose={() => setModal('')} onDone={() => (setModal(''), q.refetch())} />}
            {modal === 'person' && (
              <Modal title="Add person" onClose={() => setModal('')} footer={<Btn kind="p" busy={addP.isPending} onClick={() => addP.mutate(undefined)}>Save</Btn>}>
                <div className="fg">
                  <Field label="Full name"><input value={person.fullName} onChange={(e) => setPerson({ ...person, fullName: e.target.value })} /></Field>
                  <Field label="Role"><input value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })} /></Field>
                  <Field label="Area"><input value={person.area} onChange={(e) => setPerson({ ...person, area: e.target.value })} /></Field>
                  <Field label="Phone"><input value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} /></Field>
                </div>
              </Modal>
            )}
          </div>
        );
      }}
    </Loading>
  );
}
