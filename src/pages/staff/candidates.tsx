import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Avatar, FileButton, FileDrop, SecureImg, SecureVideo } from '../../components/files';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, useToast, Paged, Pager, DateInput } from '../../components/ui';
import { post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ago, date, dateTime, label, today } from '../../lib/format';
import { PrivateRequestDetail, REQUEST_DOCS, type PrivateRequest } from '../../components/privateRequest';
import { EMPTY, PersonalFields, PublishBox, SkillsFields, saveCandidate, type CandidateDraft, type Country } from './candidateNew';

interface Row {
  id: string;
  refNo: string;
  candidateType: string;
  fullName: string;
  lmisId: string | null;
  age: number;
  religion: string | null;
  agentName: string | null;
  isPublished: boolean;
  isGlobal: boolean;
  destinations: string[];
  photoFileId: string | null;
  clientName: string | null;
  lmisStatus: string | null;
  group: string;
  createdAt: string;
  docs: string[];
}

const GROUPS = ['Draft', 'Published', 'In process', 'Departed', 'Rejected'];

export function CandidatesList() {
  const [tab, setTab] = useState<'all' | 'regular' | 'private' | 'draft'>('all');
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [doc, setDoc] = useState('');
  const [docState, setDocState] = useState<'has' | 'missing'>('has');
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(50);
  const [sel, setSel] = useState<string[]>([]);
  const refData = useQ<{ documentTypes: Array<{ code: string; name: string }> }>(['reference'], '/reference');
  const [bulk, setBulk] = useState(false);
  const dq = useDebounced(q);
  const { can } = useAuth();
  const nav = useNavigate();
  const list = useQ<{ total: number; counts: Record<string, number>; items: Row[] }>(['candidates'], '/candidates', { tab, q: dq, group, ...(doc ? { doc, docState } : {}), offset, limit: size });
  const ref = useEnter(list.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Candidates" sub="Search by name, reference, LMIS ID or passport number.">
        {can('candidates', 'create') && (
          <Btn kind="p" icon="plus" onClick={() => nav('/staff/candidates/new')}>
            Add candidate
          </Btn>
        )}
      </PageHead>
      <div className="toolbar" data-a>
        <Tabs
          value={tab}
          onChange={(v) => {
            setTab(v);
            setOffset(0);
          }}
          items={[
            ['all', `All ${list.data ? `(${list.data.counts.all})` : ''}`],
            ['regular', 'Regular'],
            ['private', 'Private'],
            ['draft', 'Drafts'],
          ]}
        />
        <SearchBox value={q} onChange={(v) => (setQ(v), setOffset(0))} placeholder="Name, ref, LMIS or passport" />
      </div>
      <div className="toolbar" data-a>
        <button className={`chip ${group === '' ? 'on' : ''}`} onClick={() => setGroup('')}>
          Any status
        </button>
        {GROUPS.map((g) => (
          <button key={g} className={`chip ${group === g ? 'on' : ''}`} onClick={() => (setGroup(g), setOffset(0))}>
            {g}
          </button>
        ))}
        <span className="mut" style={{ fontSize: 12, marginLeft: 6 }}>Documents</span>
        <Select
          aria-label="Filter by document"
          value={doc}
          onChange={(x) => (setDoc(x), setOffset(0))}
          placeholder="Any document"
          style={{ minWidth: 200 }}
          options={(refData.data?.documentTypes ?? []).map((d) => ({ value: d.code, label: d.name }))}
        />
        {doc && (
          <Select
            aria-label="Has or missing the document"
            value={docState}
            onChange={(x) => (setDocState(x as 'has' | 'missing'), setOffset(0))}
            options={[{ value: 'has', label: 'Uploaded' }, { value: 'missing', label: 'Not uploaded' }]}
          />
        )}
        {sel.length > 0 && can('candidates', 'approve') && (
          <Btn kind="g" small icon="globe" onClick={() => setBulk(true)}>
            Publish {sel.length} selected
          </Btn>
        )}
      </div>
      <Card flat>
        <Loading q={list}>
          {() =>
            list.data!.items.length === 0 ? (
              <Empty title="No candidates match" />
            ) : (
              <div className="tw">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>
                        <input type="checkbox" aria-label="Select all" checked={sel.length > 0 && sel.length === list.data!.items.length} onChange={(e) => setSel(e.target.checked ? list.data!.items.map((i) => i.id) : [])} />
                      </th>
                      <th>Candidate</th>
                      <th>LMIS ID</th>
                      <th>Age</th>
                      <th>Agent</th>
                      <th>Visible to</th>
                      <th>Status</th>
                      <th>Client</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data!.items.map((c) => (
                      <tr key={c.id} className="cl" onClick={() => nav(`/staff/candidates/${c.id}`)}>
                        <td onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" aria-label={`Select ${c.fullName}`} checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} />
                        </td>
                        <td>
                          <div className="who">
                            <Avatar name={c.fullName} fileId={c.photoFileId} />
                            <div>
                              <b>{c.fullName}</b>
                              <small>
                                {c.refNo} {c.candidateType === 'private' && <span className="pill pk">Private</span>}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>{c.lmisId ?? '–'}</td>
                        <td>{c.age}</td>
                        <td>{c.agentName ?? 'Direct'}</td>
                        <td>{c.isPublished ? (c.isGlobal ? <span className="pill in">Global</span> : c.destinations.join(', ')) : <span className="mut">Not published</span>}</td>
                        <td>
                          <Pill s={c.group}>{c.group}</Pill> {c.lmisStatus && <span className="pill vi">{label(c.lmisStatus)}</span>}
                        </td>
                        <td>{c.clientName ?? '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </Card>
      {list.data && <Pager page={Math.floor(offset / size)} size={size} total={list.data.total} onPage={(p) => setOffset(p * size)} onSize={(n) => (setSize(n), setOffset(0))} />}
      {bulk && <BulkPublish ids={sel} onClose={() => setBulk(false)} onDone={() => (setSel([]), setBulk(false), list.refetch())} />}
    </div>
  );
}

function BulkPublish({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const countries = useQ<Country[]>(['countries'], '/countries');
  const [global, setGlobal] = useState(true);
  const [cs, setCs] = useState<string[]>([]);
  const toast = useToast();
  const m = useM(() => post<{ done: number; failed: Array<{ id: string; message: string }> }>('/candidates/bulk-publish', { ids, publish: true, isGlobal: global, countryIds: cs }), {
    onDone: (r) => {
      toast(`${r.done} published${r.failed.length ? `, ${r.failed.length} skipped: ${r.failed[0].message}` : ''}`, r.failed.length ? 'err' : 'ok');
      onDone();
    },
  });
  return (
    <Modal title={`Publish ${ids.length} candidates`} onClose={onClose} footer={<Btn kind="g" busy={m.isPending} onClick={() => m.mutate(undefined)}>Publish</Btn>}>
      <div className="toolbar">
        <button className={`chip ${global ? 'on' : ''}`} onClick={() => setGlobal(true)}>
          Global
        </button>
        <button className={`chip ${!global ? 'on' : ''}`} onClick={() => setGlobal(false)}>
          Chosen countries
        </button>
      </div>
      {!global &&
        (countries.data ?? [])
          .filter((c) => c.isDestination && c.isActive)
          .map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={cs.includes(c.id)} onChange={(e) => setCs(e.target.checked ? [...cs, c.id] : cs.filter((x) => x !== c.id))} /> {c.name}
            </label>
          ))}
    </Modal>
  );
}

interface Detail {
  id: string;
  refNo: string;
  candidateType: string;
  profileStatus: string;
  isPublished: boolean;
  publishedAt: string | null;
  isGlobal: boolean;
  destinations: Array<{ id: string; name: string }>;
  lmisId: string | null;
  fullName: string;
  gender: string;
  dateOfBirth: string;
  age: number;
  placeOfBirth: string | null;
  motherName: string | null;
  remarks: string | null;
  nationalityId: string | null;
  religion: string | null;
  maritalStatus: string | null;
  childrenCount: number;
  heightCm: number | null;
  weightKg: number | null;
  education: string | null;
  phone: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  agent: { id: string; name: string } | null;
  agentPerson: { id: string; name: string } | null;
  rejectionReason: string | null;
  passport: { number: string; issueDate: string; expiryDate: string; placeOfIssue: string; scanFileId: string | null } | null;
  skills: Array<{ id: string; name: string }>;
  languages: Array<{ language: string; level: string }>;
  experience: Array<{ countryId: string; country: string; position: string; years: number }>;
  media: Record<string, string>;
  documents: Array<{ id: string; documentType: string; typeName: string; fileId: string | null; documentNo: string | null; expiresOn: string | null; status: string; createdAt: string }>;
  events: Array<{ id: string; type: string; message: string; at: string }>;
  placement: null | { id: string; status: string; currentStage: string; client: { organisation: string; partner: string | null } | null };
  group: string;
}

function toDraft(c: Detail): CandidateDraft {
  return {
    ...EMPTY,
    candidateType: c.candidateType as 'regular',
    lmisId: c.lmisId ?? '',
    fullName: c.fullName,
    gender: c.gender as 'female',
    dateOfBirth: c.dateOfBirth,
    placeOfBirth: c.placeOfBirth ?? '',
    motherName: c.motherName ?? '',
    remarks: c.remarks ?? '',
    religion: c.religion ?? '',
    maritalStatus: c.maritalStatus ?? '',
    childrenCount: c.childrenCount,
    heightCm: c.heightCm ? String(c.heightCm) : '',
    weightKg: c.weightKg ? String(c.weightKg) : '',
    education: c.education ?? '',
    phone: c.phone ?? '',
    emergencyContactName: c.emergencyContactName ?? '',
    emergencyContactPhone: c.emergencyContactPhone ?? '',
    agentId: c.agent?.id ?? '',
    agentPersonId: c.agentPerson?.id ?? '',
    passport: c.passport ? { number: c.passport.number, issueDate: c.passport.issueDate, expiryDate: c.passport.expiryDate, placeOfIssue: c.passport.placeOfIssue } : EMPTY.passport,
    skills: c.skills.map((s) => s.name),
    languages: c.languages,
    experience: c.experience.map((x) => ({ countryId: x.countryId, position: x.position, years: x.years })),
  };
}

export function CandidateDetail() {
  const { id } = useParams();
  const q = useQ<Detail>(['candidate', id], `/candidates/${id}`);
  const { can } = useAuth();
  const [modal, setModal] = useState<'' | 'edit' | 'publish' | 'reject' | 'doc' | 'assign'>('');
  const ref = useEnter(q.data?.id);
  const toast = useToast();
  const reload = () => q.refetch();
  const unpublish = useM(() => post(`/candidates/${id}/unpublish`), { ok: 'Unpublished', onDone: reload });
  const reject = useM((reason: string) => post(`/candidates/${id}/reject`, { reason }), { ok: 'Candidate rejected', onDone: () => (setModal(''), reload()) });
  async function attach(kind: string, fileId: string) {
    try {
      await post(`/candidates/${id}/media`, { kind, fileId });
      toast('Uploaded and encrypted');
      reload();
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  }
  return (
    <Loading q={q}>
      {() => {
        const c = q.data!;
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="crumb" data-a>
              <Link to="/staff/candidates">Candidates</Link> / {c.refNo}
            </div>
            <section className="card phead" data-a style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              <Avatar name={c.fullName} fileId={c.media.photo} size="xl" />
              <div style={{ flex: 1, minWidth: 200 }}>
                <h1 style={{ fontSize: 22, fontWeight: 800 }}>{c.fullName}</h1>
                <p className="mut">
                  {c.refNo} · {c.age} years · {label(c.religion)} · {c.agent ? `via ${c.agent.name}` : 'Direct'}
                </p>
                <div className="toolbar" style={{ marginTop: 8 }}>
                  <Pill s={c.group}>{c.group}</Pill>
                  {c.candidateType === 'private' && <span className="pill pk">Private</span>}
                  {c.isPublished && <span className="pill in">{c.isGlobal ? 'Global' : c.destinations.map((d) => d.name).join(', ')}</span>}
                  {c.placement?.client && <span className="pill vi">{c.placement.client.organisation}</span>}
                </div>
              </div>
              <div className="acts">
                <Link className="btn s" to={`/staff/candidates/${c.id}/cv`}>
                  <Icon n="doc" size="sm" /> CV
                </Link>
                {can('candidates', 'edit') && c.profileStatus !== 'rejected' && (
                  <Btn icon="edit" onClick={() => setModal('edit')}>
                    Edit
                  </Btn>
                )}
                {can('candidates', 'approve') && c.candidateType === 'regular' && c.profileStatus !== 'rejected' && !c.placement && (c.isPublished ? <Btn icon="eye" busy={unpublish.isPending} onClick={() => unpublish.mutate(undefined)}>Unpublish</Btn> : <Btn kind="g" icon="globe" onClick={() => setModal('publish')}>Publish</Btn>)}
                {c.isPublished && can('candidates', 'approve') && (
                  <Btn kind="s" icon="globe" onClick={() => setModal('publish')}>
                    Change visibility
                  </Btn>
                )}
                {can('candidates', 'edit') && c.profileStatus !== 'rejected' && !c.placement && (
                  <Btn kind="d" icon="x" onClick={() => setModal('reject')}>
                    Reject
                  </Btn>
                )}
                {!c.placement && c.profileStatus !== 'rejected' && can('lmis', 'edit') && (
                  <Btn icon="plane" onClick={() => setModal('assign')} title="For a candidate a client already chose outside the portal">
                    Assign to client
                  </Btn>
                )}
                {c.placement && can('lmis') && (
                  <Link className="btn p" to={`/staff/processing/${c.placement.id}`}>
                    <Icon n="plane" size="sm" /> Processing
                  </Link>
                )}
              </div>
            </section>
            {c.rejectionReason && (
              <div className="card" data-a style={{ borderColor: 'var(--danger)', background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                <b>Rejected:</b> {c.rejectionReason}
              </div>
            )}
            <div className="g2">
              <Card title="Profile">
                <div className="kv">
                  <span>LMIS Labour ID</span>
                  <b>{c.lmisId ?? '–'}</b>
                  <span>Date of birth</span>
                  <b>{date(c.dateOfBirth)}</b>
                  <span>Place of birth</span>
                  <b>{c.placeOfBirth ?? '–'}</b>
                  <span>Mother's name</span>
                  <b>{c.motherName ?? '–'}</b>
                  <span>Marital status</span>
                  <b>
                    {label(c.maritalStatus)}, {c.childrenCount} children
                  </b>
                  <span>Height / weight</span>
                  <b>
                    {c.heightCm ?? '–'} cm / {c.weightKg ?? '–'} kg
                  </b>
                  <span>Education</span>
                  <b>{label(c.education)}</b>
                  <span>Phone</span>
                  <b>{c.phone ?? '–'}</b>
                  <span>Emergency contact</span>
                  <b>{c.emergencyContactName ? `${c.emergencyContactName} · ${c.emergencyContactPhone ?? ''}` : '–'}</b>
                  <span>Agent person</span>
                  <b>{c.agentPerson?.name ?? '–'}</b>
                  <span>Remarks on the CV</span>
                  <b style={{ fontWeight: 500 }}>{c.remarks ?? '–'}</b>
                </div>
              </Card>
              <Card title="Passport" actions={<FileButton id={c.passport?.scanFileId}>Scan</FileButton>}>
                {c.passport ? (
                  <div className="kv">
                    <span>Number</span>
                    <b>{c.passport.number}</b>
                    <span>Issued</span>
                    <b>{date(c.passport.issueDate)}</b>
                    <span>Expires</span>
                    <b>{date(c.passport.expiryDate)}</b>
                    <span>Place of issue</span>
                    <b>{c.passport.placeOfIssue}</b>
                  </div>
                ) : (
                  <Empty title="No passport" />
                )}
                <h4 style={{ margin: '16px 0 8px' }}>Skills</h4>
                <div>{c.skills.length ? c.skills.map((s) => <span key={s.id} className="tg">{s.name}</span>) : <span className="mut">None</span>}</div>
                <h4 style={{ margin: '12px 0 8px' }}>Languages</h4>
                <div>{c.languages.map((l) => <span key={l.language} className="tg">{l.language}: {l.level}</span>)}</div>
                <h4 style={{ margin: '12px 0 8px' }}>Experience</h4>
                <div>{c.experience.length ? c.experience.map((x) => <span key={x.countryId} className="tg">{x.country} · {x.position} · {x.years} y</span>) : <span className="mut">First time abroad</span>}</div>
              </Card>
            </div>
            <Card title="Photos, video and documents" actions={<span className="mut"><Icon n="lock" size="sm" /> Encrypted, private storage</span>}>
              <div className="g3">
                <FileDrop kind="photo" accept="image/*" image label="Passport-size photo" previewId={c.media.photo} onUploaded={(f) => attach('photo', f)} />
                <FileDrop kind="photo" accept="image/*" image label="Full-length photo" previewId={c.media.full_photo} onUploaded={(f) => attach('full_photo', f)} />
                <FileDrop kind="video" accept="video/*" label="Introduction video" previewId={c.media.intro_video} onUploaded={(f) => attach('intro_video', f)} />
                <FileDrop kind="passport" accept="image/*,application/pdf" label="Passport scan" previewId={c.media.passport_scan} onUploaded={(f) => attach('passport_scan', f)} />
                <FileDrop kind="document" accept="image/*,application/pdf" label="Police clearance certificate (PCC)" previewId={c.media.coc} onUploaded={(f) => attach('coc', f)} />
              </div>
              {c.media.intro_video && (
                <div style={{ marginTop: 16, maxWidth: 520 }}>
                  <SecureVideo id={c.media.intro_video} />
                </div>
              )}
            </Card>
            <div className="g2">
              <Card title="Documents" actions={can('candidates', 'edit') && <Btn small kind="s" icon="plus" onClick={() => setModal('doc')}>Add document</Btn>}>
                {c.documents.length === 0 ? (
                  <Empty icon="file" title="No documents yet" />
                ) : (
                  c.documents.map((d) => (
                    <div key={d.id} className="line-it" style={{ alignItems: 'center' }}>
                      <span className="av sm bg-c">
                        <Icon n="file" size="sm" />
                      </span>
                      <div style={{ flex: 1 }}>
                        <b>{d.typeName}</b>
                        <div className="mut" style={{ fontSize: 12 }}>
                          {d.documentNo ?? ''} {d.expiresOn ? `· expires ${date(d.expiresOn)}` : ''}
                        </div>
                      </div>
                      <Pill s={d.status} />
                      <FileButton id={d.fileId} />
                    </div>
                  ))
                )}
              </Card>
              <Card title={`Activity${c.events.length ? ` (${c.events.length})` : ''}`}>
                <ActivityList events={c.events} />
              </Card>
            </div>
            {can('accounting') && <Link to={`/staff/accounting/reports/candidate-wise?candidate=${c.id}`} className="btn s" style={{ alignSelf: 'flex-start' }}><Icon n="book" size="sm" /> Candidate account</Link>}
            {modal === 'edit' && <EditCandidate c={c} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'publish' && (
              <Modal title="Publish to clients" onClose={() => setModal('')}>
                <PublishBox id={c.id} onDone={() => (setModal(''), reload())} />
              </Modal>
            )}
            {modal === 'reject' && <ReasonModal title="Reject candidate" action="Reject" busy={reject.isPending} onClose={() => setModal('')} onSubmit={(r) => reject.mutate(r)} />}
            {modal === 'assign' && <AssignToClient candidateId={c.id} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'doc' && <AddDocument candidateId={c.id} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
          </div>
        );
      }}
    </Loading>
  );
}

function EditCandidate({ c, onClose, onDone }: { c: Detail; onClose: () => void; onDone: () => void }) {
  const [d, setD] = useState(toDraft(c));
  const [tab, setTab] = useState<'personal' | 'passport' | 'skills'>('personal');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (p: Partial<CandidateDraft>) => setD((x) => ({ ...x, ...p }));
  const m = useM(() => saveCandidate(c.id, d), { ok: 'Profile saved', onDone });
  return (
    <Modal
      wide
      title={`Edit ${c.refNo}`}
      onClose={onClose}
      footer={
        <Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined, { onError: (e) => setErrors(Object.fromEntries(((e as { errors?: Array<{ path: string; message: string }> }).errors ?? []).map((x) => [x.path, x.message]))) })}>
          Save changes
        </Btn>
      }
    >
      <Tabs value={tab} onChange={setTab} items={[['personal', 'Personal'], ['passport', 'Passport and LMIS'], ['skills', 'Skills and experience']]} />
      {tab === 'personal' && <PersonalFields d={d} set={set} errors={errors} />}
      {tab === 'passport' && (
        <div className="fg">
          <Field label="LMIS Labour ID" error={errors.lmisId}>
            <input value={d.lmisId} onChange={(e) => set({ lmisId: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Passport number" error={errors['passport.number']} hint="A new number keeps the old passport in history">
            <input value={d.passport.number} onChange={(e) => set({ passport: { ...d.passport, number: e.target.value.toUpperCase() } })} />
          </Field>
          <Field label="Issue date" error={errors['passport.issueDate']}>
            <DateInput value={d.passport.issueDate} onChange={(e) => set({ passport: { ...d.passport, issueDate: e.target.value } })} />
          </Field>
          <Field label="Expiry date">
            <DateInput value={d.passport.expiryDate} onChange={(e) => set({ passport: { ...d.passport, expiryDate: e.target.value } })} />
          </Field>
          <Field label="Place of issue">
            <input value={d.passport.placeOfIssue} onChange={(e) => set({ passport: { ...d.passport, placeOfIssue: e.target.value } })} />
          </Field>
        </div>
      )}
      {tab === 'skills' && <SkillsFields d={d} set={set} />}
    </Modal>
  );
}

interface AssignOptions {
  clients: Array<{ id: string; name: string }>;
  partners: Array<{ id: string; name: string }>;
  stages: Array<{ code: string; name: string }>;
}

/**
 * Records a selection made outside the portal (by phone or email, or before Careall used this app): the client,
 * the date they chose the candidate, the visa and agreement if they are in, and how far processing has got.
 */
function AssignToClient({ candidateId, onClose, onDone }: { candidateId: string; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ organisationId: '', partnerId: '', selectedOn: today(), reachedStage: 'selected', reachedOn: '', visaFileId: '', visaNumber: '', agreementFileId: '', note: '' });
  const opts = useQ<AssignOptions>(['assign-options', v.organisationId], `/processing/assign-options${v.organisationId ? `?organisationId=${v.organisationId}` : ''}`);
  const nav = useNavigate();
  const m = useM(
    () =>
      post<{ placementId: string }>(`/candidates/${candidateId}/assign`, {
        organisationId: v.organisationId,
        partnerId: v.partnerId || null,
        selectedOn: v.selectedOn,
        reachedStage: v.reachedStage === 'selected' ? null : v.reachedStage,
        reachedOn: v.reachedStage === 'selected' ? null : v.reachedOn || null,
        visaFileId: v.visaFileId || null,
        visaNumber: v.visaNumber || null,
        agreementFileId: v.agreementFileId || null,
        note: v.note || null,
      }),
    { ok: 'Assigned to the client', invalidate: [['candidate', candidateId], ['processing'], ['badges']], onDone: (r) => (onDone(), nav(`/staff/processing/${r.placementId}`)) },
  );
  const o = opts.data;
  const stages = o?.stages ?? [];
  const pick = (organisationId: string) => setV((x) => ({ ...x, organisationId, partnerId: '', reachedStage: 'selected' }));
  return (
    <Modal
      title="Assign to client"
      wide
      onClose={onClose}
      footer={
        <Btn kind="p" icon="check" busy={m.isPending} disabled={!v.organisationId || !v.selectedOn} onClick={() => m.mutate(undefined)}>
          Assign
        </Btn>
      }
    >
      <p className="mut" style={{ marginTop: 0 }}>
        For a candidate the client already chose outside the portal. The client is told and sees the candidate under their selections. Later stages can still be recorded from the processing page.
      </p>
      <div className="fg">
        <Field label="Client">
          <Select value={v.organisationId} onChange={pick} placeholder="Choose the client" options={(o?.clients ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        {(o?.partners.length ?? 0) > 0 && (
          <Field label="Partner (optional)">
            <Select value={v.partnerId} onChange={(x) => setV({ ...v, partnerId: x })} placeholder="Head office" options={o!.partners.map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
        )}
        <Field label="Chosen on">
          <DateInput value={v.selectedOn} max={today()} onChange={(e) => setV({ ...v, selectedOn: e.target.value })} />
        </Field>
        <Field label="Stage already reached">
          <Select
            value={v.reachedStage}
            disabled={!v.organisationId}
            onChange={(x) => setV({ ...v, reachedStage: x })}
            options={stages.length ? stages.map((s) => ({ value: s.code, label: s.name })) : [{ value: 'selected', label: 'Selected' }]}
          />
        </Field>
        {v.reachedStage !== 'selected' && (
          <Field label="Stages done on (optional)">
            <DateInput value={v.reachedOn} min={v.selectedOn} max={today()} onChange={(e) => setV({ ...v, reachedOn: e.target.value })} />
          </Field>
        )}
        <Field label="Visa number (optional)">
          <input value={v.visaNumber} onChange={(e) => setV({ ...v, visaNumber: e.target.value })} />
        </Field>
      </div>
      {v.reachedStage !== 'selected' && (
        <p className="mut" style={{ fontSize: 13 }}>
          Every stage up to this one is marked done{v.reachedOn ? ` on ${date(v.reachedOn)}` : ' on the date the client chose the candidate'}. You can change single dates later.
        </p>
      )}
      <div className="g2" style={{ marginTop: 12 }}>
        <FileDrop kind="document" accept="image/*,application/pdf" label="Visa (optional)" previewId={v.visaFileId || null} onUploaded={(id) => setV((x) => ({ ...x, visaFileId: id }))} />
        <FileDrop kind="document" accept="image/*,application/pdf" label="Signed agreement (optional)" previewId={v.agreementFileId || null} onUploaded={(id) => setV((x) => ({ ...x, agreementFileId: id }))} />
      </div>
      <Field label="Note (optional)">
        <input value={v.note} placeholder="For example: chosen by phone on the client's visit" onChange={(e) => setV({ ...v, note: e.target.value })} />
      </Field>
    </Modal>
  );
}

function AddDocument({ candidateId, onClose, onDone }: { candidateId: string; onClose: () => void; onDone: () => void }) {
  const ref = useQ<{ documentTypes: Array<{ code: string; name: string; hasExpiry: boolean }> }>(['reference'], '/reference');
  const [v, setV] = useState({ documentType: 'medical', fileId: '', documentNo: '', issuedOn: '', expiresOn: '', status: 'valid' });
  const m = useM(() => post(`/candidates/${candidateId}/documents`, { ...v, fileId: v.fileId || null, documentNo: v.documentNo || null, issuedOn: v.issuedOn || null, expiresOn: v.expiresOn || null }), { ok: 'Document recorded', onDone });
  const t = ref.data?.documentTypes.find((x) => x.code === v.documentType);
  return (
    <Modal title="Add document" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Type">
          <Select value={v.documentType} onChange={(x) => setV({ ...v, documentType: x })} options={(ref.data?.documentTypes ?? []).map((d) => ({ value: d.code, label: d.name }))} />
        </Field>
        <Field label="Document number">
          <input value={v.documentNo} onChange={(e) => setV({ ...v, documentNo: e.target.value })} />
        </Field>
        <Field label="Issued on">
          <DateInput value={v.issuedOn} onChange={(e) => setV({ ...v, issuedOn: e.target.value })} />
        </Field>
        {t?.hasExpiry && (
          <Field label="Expires on">
            <DateInput value={v.expiresOn} onChange={(e) => setV({ ...v, expiresOn: e.target.value })} />
          </Field>
        )}
        <Field label="Status">
          <Select value={v.status} onChange={(x) => setV({ ...v, status: x })} options={['pending', 'valid', 'rejected', 'missing'].map((s) => ({ value: s, label: label(s) }))} />
        </Field>
      </div>
      <FileDrop kind="document" accept="image/*,application/pdf" label="Upload the file" previewId={v.fileId || null} onUploaded={(id) => setV((x) => ({ ...x, fileId: id }))} />
    </Modal>
  );
}

export function PrivateRequests() {
  const q = useQ<PrivateRequest[]>(['private-requests'], '/private-requests');
  const { can } = useAuth();
  const [decline, setDecline] = useState<string | null>(null);
  const [view, setView] = useState<string | null>(null);
  // Accepting opens the registration screen straight away; the profile is linked to the request when created.
  const accept = useM((id: string) => post(`/private-requests/${id}/decide`, { accept: true, candidateId: null }).then(() => id), {
    ok: 'Request accepted. Register the candidate now.',
    invalidate: [['private-requests'], ['badges']],
    onDone: (id) => nav(`/staff/candidates/new?request=${id}`),
  });
  const declineM = useM((id: string) => post(`/private-requests/${id}/decide`, { accept: false, candidateId: null }), { ok: 'Request declined', invalidate: [['badges']], onDone: () => (setDecline(null), setView(null), q.refetch()) });
  const shown = view ? q.data?.find((r) => r.id === view) : undefined;
  const pending = (r: PrivateRequest) => r.status === 'new' || (r.status === 'accepted' && !r.placementId);
  const nav = useNavigate();
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Private requests" sub="Accept a request to register the candidate. The new profile is added to the request with the client's documents, and is then processed like any other selected candidate." />
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? (
              <Empty icon="heart" title="No private requests" />
            ) : (
              <Paged items={q.data!} size={25}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead>
                        <tr>
                          <th>Requested</th>
                          <th>Client</th>
                          <th>Candidate</th>
                          <th>Passport no.</th>
                          <th>Sponsor</th>
                          <th>Documents</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id} className="cl" onClick={() => setView(r.id)}>
                            <td>{dateTime(r.createdAt)}</td>
                            <td>{r.organisation}</td>
                            <td>
                              <b>{r.candidateName}</b>
                              <div className="mut" style={{ fontSize: 12 }}>{r.candidatePhone ?? ''}</div>
                            </td>
                            <td>{r.passportNumber ?? <span className="mut">–</span>}</td>
                            <td>
                              {r.sponsorName}
                              <div className="mut" style={{ fontSize: 12 }}>{r.sponsorPhone}</div>
                            </td>
                            <td>
                              {REQUEST_DOCS.filter((d) => r[d.key]).map((d) => d.label).join(', ') || <span className="mut">None</span>}
                            </td>
                            <td>
                              <Pill s={r.status} />
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <div className="acts" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                                <Btn small kind="ghost" icon="eye" onClick={() => setView(r.id)}>Details</Btn>
                                {r.status === 'new' && can('candidates', 'approve') && (
                                  <>
                                    <Btn small kind="g" icon="check" busy={accept.isPending && accept.variables === r.id} onClick={() => accept.mutate(r.id)}>Accept</Btn>
                                    <Btn small kind="ghost" onClick={() => setDecline(r.id)}>Decline</Btn>
                                  </>
                                )}
                                {r.status === 'accepted' && !r.placementId && (
                                  <Btn small kind="p" icon="plus" onClick={() => nav(`/staff/candidates/new?request=${r.id}`)}>Register candidate</Btn>
                                )}
                              </div>
                              {r.placementId && r.candidateId && (
                                <Btn small kind="g" icon="eye" onClick={() => nav(`/staff/candidates/${r.candidateId}`)}>Open candidate</Btn>
                              )}
                            </td>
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
      {shown && (
        <PrivateRequestDetail
          r={shown}
          onClose={() => setView(null)}
          footer={
            shown.status === 'new' && can('candidates', 'approve') ? (
              <>
                <Btn kind="ghost" onClick={() => setDecline(shown.id)}>Decline</Btn>
                <Btn kind="g" icon="check" busy={accept.isPending} onClick={() => accept.mutate(shown.id)}>Accept and register</Btn>
              </>
            ) : pending(shown) ? (
              <Btn kind="p" icon="plus" onClick={() => nav(`/staff/candidates/new?request=${shown.id}`)}>Register candidate</Btn>
            ) : shown.candidateId ? (
              <Btn kind="g" icon="eye" onClick={() => nav(`/staff/candidates/${shown.candidateId}`)}>Open candidate</Btn>
            ) : undefined
          }
        />
      )}
      {decline && (
        <Modal
          title="Decline this request?"
          onClose={() => setDecline(null)}
          footer={
            <>
              <Btn onClick={() => setDecline(null)}>Cancel</Btn>
              <Btn kind="d" busy={declineM.isPending} onClick={() => declineM.mutate(decline)}>Decline</Btn>
            </>
          }
        >
          <p className="mut">The client sees the request as declined. This cannot be undone.</p>
        </Modal>
      )}
    </div>
  );
}

/** The latest five events, with a button to show the rest. */
function ActivityList({ events }: { events: Array<{ id: string; message: string; at: string }> }) {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, 5);
  if (!events.length) return <Empty title="No activity yet" />;
  return (
    <>
      <div className="tl">
        {shown.map((e) => (
          <div key={e.id} className="t dn">
            <span className="d">
              <Icon n="check" size="sm" />
            </span>
            <span>{e.message}</span>
            <span className="tm">{ago(e.at)}</span>
          </div>
        ))}
      </div>
      {events.length > 5 && (
        <Btn small kind="ghost" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show ${events.length - 5} more`}
        </Btn>
      )}
    </>
  );
}

export { SecureImg };
