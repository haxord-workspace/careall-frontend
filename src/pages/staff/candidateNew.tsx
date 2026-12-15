import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import { FileButton, FileDrop } from '../../components/files';
import { REQUEST_DOCS, type PrivateRequest } from '../../components/privateRequest';
import { Icon } from '../../components/icons';
import { Btn, Card, Field, PageHead, Select, fieldErrors, useEnter, useM, useQ, useToast, DateInput } from '../../components/ui';
import { patch, post } from '../../lib/api';
import { date, today } from '../../lib/format';

export type Country = { id: string; name: string; iso2: string; isDestination: boolean; isActive: boolean };
type Skill = { id: string; name: string };
type Agent = { id: string; name: string };

export interface CandidateDraft {
  candidateType: 'regular' | 'private';
  lmisId: string;
  fullName: string;
  gender: 'female' | 'male';
  dateOfBirth: string;
  placeOfBirth: string;
  motherName: string;
  remarks: string;
  religion: string;
  maritalStatus: string;
  childrenCount: number;
  heightCm: string;
  weightKg: string;
  education: string;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  agentId: string;
  agentPersonId: string;
  passport: { number: string; issueDate: string; expiryDate: string; placeOfIssue: string };
  skills: string[];
  saveNewSkills: boolean;
  languages: Array<{ language: string; level: string }>;
  experience: Array<{ countryId: string; position: string; years: number }>;
}

export const EMPTY: CandidateDraft = {
  candidateType: 'regular',
  lmisId: '',
  fullName: '',
  gender: 'female',
  dateOfBirth: '',
  placeOfBirth: '',
  motherName: '',
  remarks: '',
  religion: '',
  maritalStatus: 'single',
  childrenCount: 0,
  heightCm: '',
  weightKg: '',
  education: '',
  phone: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  agentId: '',
  agentPersonId: '',
  passport: { number: '', issueDate: '', expiryDate: '', placeOfIssue: 'Ethiopia' },
  skills: [],
  saveNewSkills: false,
  languages: [
    { language: 'Amharic', level: 'fluent' },
    { language: 'Arabic', level: 'little' },
    { language: 'English', level: 'little' },
  ],
  experience: [],
};

const opt = (xs: string[]) => xs.map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) }));
const LEVELS = opt(['none', 'little', 'fair', 'good', 'fluent']);

/** Converts the form into the API body (empty strings become null, numbers become numbers). */
export function toBody(d: CandidateDraft) {
  const n = (v: string) => (v === '' ? null : Number(v));
  const s = (v: string) => (v.trim() === '' ? null : v.trim());
  return {
    candidateType: d.candidateType,
    lmisId: s(d.lmisId),
    fullName: d.fullName.trim(),
    gender: d.gender,
    dateOfBirth: d.dateOfBirth,
    placeOfBirth: s(d.placeOfBirth),
    motherName: s(d.motherName),
    remarks: s(d.remarks),
    religion: s(d.religion),
    maritalStatus: s(d.maritalStatus),
    childrenCount: Number(d.childrenCount) || 0,
    heightCm: n(d.heightCm),
    weightKg: n(d.weightKg),
    education: s(d.education),
    phone: s(d.phone),
    emergencyContactName: s(d.emergencyContactName),
    emergencyContactPhone: s(d.emergencyContactPhone),
    agentId: s(d.agentId),
    agentPersonId: s(d.agentPersonId),
    passport: d.passport,
    skills: d.skills,
    saveNewSkills: d.saveNewSkills,
    languages: d.languages.filter((l) => l.language.trim()),
    experience: d.experience.filter((x) => x.countryId).map((x) => ({ ...x, years: Number(x.years) })),
  };
}

export function PersonalFields({ d, set, errors }: { d: CandidateDraft; set: (p: Partial<CandidateDraft>) => void; errors: Record<string, string> }) {
  const agents = useQ<Agent[]>(['agents'], '/agents');
  const people = useQ<{ people: Array<{ id: string; fullName: string; isActive: boolean }> }>(['agent', d.agentId], d.agentId ? `/agents/${d.agentId}` : null);
  return (
    <div className="fg">
      <Field label="Full name (as in passport)" error={errors.fullName}>
        <input value={d.fullName} onChange={(e) => set({ fullName: e.target.value })} />
      </Field>
      <Field label="Gender">
        <Select value={d.gender} onChange={(v) => set({ gender: v as 'female' })} options={opt(['female', 'male'])} />
      </Field>
      <Field label="Date of birth" error={errors.dateOfBirth}>
        <DateInput value={d.dateOfBirth} max={today()} onChange={(e) => set({ dateOfBirth: e.target.value })} />
      </Field>
      <Field label="Place of birth">
        <input value={d.placeOfBirth} onChange={(e) => set({ placeOfBirth: e.target.value })} />
      </Field>
      <Field label="Mother's name">
        <input value={d.motherName} onChange={(e) => set({ motherName: e.target.value })} />
      </Field>
      <Field label="Religion">
        <Select value={d.religion} onChange={(v) => set({ religion: v })} options={opt(['muslim', 'christian', 'other'])} placeholder="Choose" />
      </Field>
      <Field label="Marital status">
        <Select value={d.maritalStatus} onChange={(v) => set({ maritalStatus: v })} options={opt(['single', 'married', 'divorced', 'widowed'])} />
      </Field>
      <Field label="Children">
        <input type="number" min={0} max={20} value={d.childrenCount} onChange={(e) => set({ childrenCount: Number(e.target.value) })} />
      </Field>
      <Field label="Height (cm)">
        <input type="number" min={100} max={230} value={d.heightCm} onChange={(e) => set({ heightCm: e.target.value })} />
      </Field>
      <Field label="Weight (kg)">
        <input type="number" min={30} max={200} value={d.weightKg} onChange={(e) => set({ weightKg: e.target.value })} />
      </Field>
      <Field label="Education">
        <Select value={d.education} onChange={(v) => set({ education: v })} options={opt(['none', 'elementary', 'secondary', 'diploma', 'degree'])} placeholder="Choose" />
      </Field>
      <Field label="Phone">
        <input value={d.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" />
      </Field>
      <Field label="Emergency contact name">
        <input value={d.emergencyContactName} onChange={(e) => set({ emergencyContactName: e.target.value })} />
      </Field>
      <Field label="Emergency contact phone">
        <input value={d.emergencyContactPhone} onChange={(e) => set({ emergencyContactPhone: e.target.value })} inputMode="tel" />
      </Field>
      <Field label="Brought by agent" error={errors.agentId}>
        <Select value={d.agentId} onChange={(v) => set({ agentId: v, agentPersonId: '' })} options={(agents.data ?? []).map((a) => ({ value: a.id, label: a.name }))} placeholder="Direct (no agent)" />
      </Field>
      <Field label="Agent's person" error={errors.agentPersonId}>
        <Select value={d.agentPersonId} disabled={!d.agentId} onChange={(v) => set({ agentPersonId: v })} options={(people.data?.people ?? []).filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.fullName }))} placeholder="Not recorded" />
      </Field>
      <Field label="Remarks on the CV" span hint="One or two lines, e.g. Willing to do cleaning, baby-sitting, ironing and cooking.">
        <textarea rows={2} maxLength={500} value={d.remarks} onChange={(e) => set({ remarks: e.target.value })} />
      </Field>
    </div>
  );
}

export function SkillsFields({ d, set }: { d: CandidateDraft; set: (p: Partial<CandidateDraft>) => void }) {
  const skills = useQ<Skill[]>(['skills'], '/skills');
  const countries = useQ<Country[]>(['countries'], '/countries');
  const [custom, setCustom] = useState('');
  const toggle = (n: string) => set({ skills: d.skills.includes(n) ? d.skills.filter((s) => s !== n) : [...d.skills, n] });
  const listed = new Set((skills.data ?? []).map((s) => s.name));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <b>Skills</b>
        <div className="toolbar" style={{ marginTop: 8 }}>
          {[...(skills.data ?? []).map((s) => s.name), ...d.skills.filter((s) => !listed.has(s))].map((n) => (
            <button key={n} type="button" className={`chip ${d.skills.includes(n) ? 'on' : ''}`} onClick={() => toggle(n)}>
              {d.skills.includes(n) && <Icon n="check" size="sm" />}
              {n}
            </button>
          ))}
        </div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <input className="inp" placeholder="Add a skill" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), custom.trim() && (toggle(custom.trim()), setCustom('')))} />
          <Btn small kind="s" icon="plus" onClick={() => custom.trim() && (toggle(custom.trim()), setCustom(''))}>
            Add
          </Btn>
          <label className="check">
            <input type="checkbox" checked={d.saveNewSkills} onChange={(e) => set({ saveNewSkills: e.target.checked })} /> Save new skills to the list
          </label>
        </div>
      </div>
      <div>
        <b>Languages</b>
        {d.languages.map((l, i) => (
          <div key={i} className="toolbar" style={{ marginTop: 8 }}>
            <input className="inp" value={l.language} onChange={(e) => set({ languages: d.languages.map((x, j) => (j === i ? { ...x, language: e.target.value } : x)) })} />
            <Select className="inp" value={l.level} onChange={(v) => set({ languages: d.languages.map((x, j) => (j === i ? { ...x, level: v } : x)) })} aria-label="Level" options={LEVELS} />
            <Btn small kind="ghost" icon="trash" aria-label="Remove language" onClick={() => set({ languages: d.languages.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Btn small kind="s" icon="plus" className="mt-2" onClick={() => set({ languages: [...d.languages, { language: '', level: 'little' }] })}>
          Language
        </Btn>
      </div>
      <div>
        <b>Work experience abroad</b>
        {d.experience.length === 0 && <p className="mut">No experience recorded (first time abroad).</p>}
        {d.experience.map((x, i) => (
          <div key={i} className="toolbar" style={{ marginTop: 8 }}>
            <Select className="inp" value={x.countryId} onChange={(v) => set({ experience: d.experience.map((y, j) => (j === i ? { ...y, countryId: v } : y)) })} aria-label="Country" placeholder="Country" options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
            <input className="inp" value={x.position} onChange={(e) => set({ experience: d.experience.map((y, j) => (j === i ? { ...y, position: e.target.value } : y)) })} />
            <input className="inp" type="number" min={0} max={40} step={0.5} style={{ minWidth: 90, width: 90 }} value={x.years} onChange={(e) => set({ experience: d.experience.map((y, j) => (j === i ? { ...y, years: Number(e.target.value) } : y)) })} />
            <span className="mut">years</span>
            <Btn small kind="ghost" icon="trash" aria-label="Remove" onClick={() => set({ experience: d.experience.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Btn small kind="s" icon="plus" className="mt-2" onClick={() => set({ experience: [...d.experience, { countryId: '', position: 'Housemaid', years: 1 }] })}>
          Experience
        </Btn>
      </div>
    </div>
  );
}

export function PublishBox({ id, onDone }: { id: string; onDone: () => void }) {
  const countries = useQ<Country[]>(['countries'], '/countries');
  const [global, setGlobal] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const dest = (countries.data ?? []).filter((c) => c.isDestination && c.isActive);
  async function go() {
    setBusy(true);
    try {
      await post(`/candidates/${id}/publish`, { isGlobal: global, countryIds: global ? [] : ids });
      toast('Published. Clients can now see this candidate.');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="toolbar">
        <button type="button" className={`chip ${global ? 'on' : ''}`} onClick={() => setGlobal(true)}>
          <Icon n="globe" size="sm" /> Global: every client
        </button>
        <button type="button" className={`chip ${!global ? 'on' : ''}`} onClick={() => setGlobal(false)}>
          <Icon n="tag" size="sm" /> Chosen countries
        </button>
      </div>
      {!global && (
        <div className="toolbar">
          {dest.map((c) => (
            <label key={c.id} className="check chip" style={{ background: ids.includes(c.id) ? 'var(--tint, #EEF2FF)' : 'var(--sf, #fff)' }}>
              <input type="checkbox" checked={ids.includes(c.id)} onChange={(e) => setIds(e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))} />
              {c.name}
            </label>
          ))}
          {dest.length === 0 && <span className="mut">Turn on destination countries in Settings first.</span>}
        </div>
      )}
      <div>
        <Btn kind="g" icon="globe" busy={busy} disabled={!global && ids.length === 0} onClick={go}>
          Publish
        </Btn>
      </div>
    </div>
  );
}

const STEPS = ['Eligibility', 'Personal', 'Skills', 'Review', 'Photos and documents', 'Publish'];

export function CandidateNew() {
  const [step, setStep] = useState(0);
  const [d, setD] = useState<CandidateDraft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [check, setCheck] = useState<{ eligible: boolean; errors: Array<{ path: string; message: string }> } | null>(null);
  const [created, setCreated] = useState<{ id: string; refNo: string } | null>(null);
  const [media, setMedia] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  const qc = useQueryClient();
  const ref = useEnter(step);
  const set = (p: Partial<CandidateDraft>) => setD((x) => ({ ...x, ...p }));
  const setP = (p: Partial<CandidateDraft['passport']>) => setD((x) => ({ ...x, passport: { ...x.passport, ...p } }));
  // Opened from a client's private request: prefill what the client gave, then link the new profile to it.
  const [params] = useSearchParams();
  const requestId = params.get('request');
  const reqs = useQ<PrivateRequest[]>(['private-requests'], requestId ? '/private-requests' : null);
  const req = reqs.data?.find((r) => r.id === requestId) ?? null;
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!req || prefilled) return;
    setPrefilled(true);
    setD((x) => ({ ...x, candidateType: 'private', fullName: x.fullName || req.candidateName || '', phone: x.phone || req.candidatePhone || '', passport: { ...x.passport, number: x.passport.number || req.passportNumber || '' } }));
  }, [req, prefilled]);
  // Registration from an accepted private request: the new profile is linked to the request as soon as it is
  // created, so the client's selection starts at once. No separate linking step.
  const forRequest = Boolean(req && req.status === 'accepted' && !req.placementId);
  const [linked, setLinked] = useState(false);

  async function runCheck() {
    setBusy(true);
    try {
      const r = await post('/candidates/check-eligibility', { lmisId: d.lmisId || null, passportNumber: d.passport.number || null, dateOfBirth: d.dateOfBirth || undefined, issueDate: d.passport.issueDate || undefined, expiryDate: d.passport.expiryDate || undefined });
      setCheck(r);
      setErrors(Object.fromEntries(r.errors.map((e: { path: string; message: string }) => [e.path, e.message])));
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    setBusy(true);
    try {
      const r = await post<{ id: string; refNo: string }>('/candidates', toBody(d));
      setCreated(r);
      if (forRequest) {
        try {
          await post(`/private-requests/${requestId}/decide`, { accept: true, candidateId: r.id });
          setLinked(true);
          qc.invalidateQueries({ queryKey: ['private-requests'] });
          qc.invalidateQueries({ queryKey: ['badges'] });
          toast(`Profile ${r.refNo} created for ${req!.organisation}'s request`);
        } catch (e) {
          toast(`Profile ${r.refNo} created, but it could not be added to the request: ${(e as Error).message}`, 'err');
        }
      } else toast(`Profile ${r.refNo} created`);
      setStep(4);
    } catch (e) {
      setErrors(fieldErrors(e));
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  }
  async function attach(kind: string, fileId: string) {
    await post(`/candidates/${created!.id}/media`, { kind, fileId });
    setMedia((m) => ({ ...m, [kind]: fileId }));
    toast('Uploaded and encrypted');
  }
  const canNext = [
    Boolean(check?.eligible && d.dateOfBirth && d.passport.number && (d.candidateType === 'private' || d.lmisId)),
    Boolean(d.fullName.trim() && d.dateOfBirth),
    true,
    true,
    true,
    true,
  ][step];

  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHead title="Add candidate" sub="Check eligibility first, then build the profile, upload the photos and publish." />
      {req && (
        <div className="cvf-pos" style={{ borderRadius: 10 }}>
          {req.status === 'new' ? (
            <>Accept <b>{req.organisation}</b>'s request for <b>{req.candidateName}</b> first, from Candidates → Private requests.</>
          ) : req.placementId || linked ? (
            <>This profile is {req.organisation}'s private candidate. Processing, documents and invoicing now work as for any selected candidate.</>
          ) : (
            <>Registering <b>{req.candidateName}</b> for <b>{req.organisation}</b>'s accepted request. Fill in everything as for any candidate. When you create the profile it is added to the request, with the client's documents, and processing starts.</>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {REQUEST_DOCS.filter((d) => req[d.key]).map((d) => (
              <FileButton key={d.key} id={req[d.key]}>{d.label}</FileButton>
            ))}
            {req.labourIdFileId && <FileButton id={req.labourIdFileId}>Labour ID</FileButton>}
            {req.labourIdNumber && <span className="pill">Labour ID: {req.labourIdNumber}</span>}
          </div>
        </div>
      )}
      <div className="steps" data-a>
        {STEPS.map((s, i) => (
          <div key={s} className={`step ${i === step ? 'on' : i < step ? 'dn' : ''}`}>
            <b>{i < step ? <Icon n="check" size="sm" /> : i + 1}</b>
            {s}
          </div>
        ))}
      </div>
      {step === 0 && (
        <Card title="1. Eligibility check" actions={<span className="mut">LMIS and passport are checked for duplicates</span>}>
          <div className="fg">
            <Field label="Candidate type">
              <Select value={d.candidateType} onChange={(v) => set({ candidateType: v as 'regular' })} options={[{ value: 'regular', label: 'Regular (published to clients)' }, { value: 'private', label: 'Private (requested by a client)' }]} />
            </Field>
            <Field label="LMIS Labour ID" error={errors.lmisId} hint={d.candidateType === 'private' ? 'Optional for private candidates' : 'Required'}>
              <input value={d.lmisId} onChange={(e) => set({ lmisId: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Passport number" error={errors['passport.number']}>
              <input value={d.passport.number} onChange={(e) => setP({ number: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Date of birth" error={errors.dateOfBirth}>
              <DateInput value={d.dateOfBirth} max={today()} onChange={(e) => set({ dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Passport issue date" error={errors['passport.issueDate']}>
              <DateInput value={d.passport.issueDate} onChange={(e) => setP({ issueDate: e.target.value })} />
            </Field>
            <Field label="Passport expiry date" error={errors['passport.expiryDate']} hint="Must be valid for at least 6 more months">
              <DateInput value={d.passport.expiryDate} onChange={(e) => setP({ expiryDate: e.target.value })} />
            </Field>
            <Field label="Place of issue">
              <input value={d.passport.placeOfIssue} onChange={(e) => setP({ placeOfIssue: e.target.value })} />
            </Field>
          </div>
          <div className="toolbar" style={{ marginTop: 16 }}>
            <Btn kind="c" icon="shield" busy={busy} onClick={runCheck} disabled={!d.passport.number || !d.dateOfBirth}>
              Check eligibility
            </Btn>
            {check && (check.eligible ? <span className="pill ok">Eligible. Continue to personal details.</span> : <span className="pill bd">Not eligible: {check.errors.map((e) => e.message).join('; ')}</span>)}
          </div>
        </Card>
      )}
      {step === 1 && (
        <Card title="2. Personal details">
          <PersonalFields d={d} set={set} errors={errors} />
        </Card>
      )}
      {step === 2 && (
        <Card title="3. Skills, languages and experience">
          <SkillsFields d={d} set={set} />
        </Card>
      )}
      {step === 3 && (
        <Card title="4. Review">
          <div className="kv">
            <span>Type</span>
            <b>{d.candidateType}</b>
            <span>Name</span>
            <b>{d.fullName}</b>
            <span>LMIS ID</span>
            <b>{d.lmisId || '–'}</b>
            <span>Passport</span>
            <b>
              {d.passport.number} · expires {date(d.passport.expiryDate)}
            </b>
            <span>Date of birth</span>
            <b>{d.dateOfBirth}</b>
            <span>Skills</span>
            <b>{d.skills.join(', ') || '–'}</b>
            <span>Languages</span>
            <b>{d.languages.map((l) => `${l.language} (${l.level})`).join(', ')}</b>
            <span>Experience</span>
            <b>{d.experience.length ? `${d.experience.reduce((a, b) => a + Number(b.years), 0)} years` : 'None'}</b>
          </div>
          <p className="mut" style={{ marginTop: 14 }}>
            <Icon n="lock" size="sm" /> Name, date of birth, phones, LMIS ID and passport number are encrypted before they are stored.
          </p>
          {Object.keys(errors).length > 0 && <p className="ferr">{Object.values(errors).join('; ')}</p>}
        </Card>
      )}
      {step === 4 && created && (
        <Card title={`5. Photos and documents for ${created.refNo}`} actions={<span className="mut">Stored encrypted in private storage</span>}>
          <div className="g2">
            <FileDrop kind="photo" accept="image/jpeg,image/png,image/webp" image label="Passport-size photo" hint="Required to publish" previewId={media.photo} onUploaded={(id) => attach('photo', id)} />
            <FileDrop kind="photo" accept="image/jpeg,image/png,image/webp" image label="Full-length photo" previewId={media.full_photo} onUploaded={(id) => attach('full_photo', id)} />
            <FileDrop kind="video" accept="video/mp4,video/webm,video/quicktime" label="Introduction video" hint="MP4 or WebM" previewId={media.intro_video} onUploaded={(id) => attach('intro_video', id)} />
            <FileDrop kind="passport" accept="image/jpeg,image/png,application/pdf" label="Passport scan" hint="Never shown to clients before selection" previewId={media.passport_scan} onUploaded={(id) => attach('passport_scan', id)} />
            <FileDrop kind="document" accept="image/jpeg,image/png,application/pdf" label="Police clearance certificate (PCC)" previewId={media.coc} onUploaded={(id) => attach('coc', id)} />
          </div>
        </Card>
      )}
      {step === 5 && created && (
        <Card title="6. Publish to clients">
          {d.candidateType === 'private' ? (
            <p className="mut">Private candidates are not published to other clients. They are processed for the client who requested them.</p>
          ) : (
            <PublishBox id={created.id} onDone={() => nav(`/staff/candidates/${created.id}`)} />
          )}
        </Card>
      )}
      <div className="acts" style={{ justifyContent: 'space-between' }}>
        <Btn icon="left" onClick={() => (step > 0 && step !== 4 ? setStep(step - 1) : nav('/staff/candidates'))}>
          {step === 0 || step === 4 ? 'Cancel' : 'Back'}
        </Btn>
        {step < 3 && (
          <Btn kind="p" disabled={!canNext} onClick={() => setStep(step + 1)}>
            Continue
          </Btn>
        )}
        {step === 3 && (
          <Btn kind="g" icon="check" busy={busy} disabled={Boolean(requestId) && !forRequest} title={requestId && !forRequest ? 'Accept the request first' : undefined} onClick={create}>
            Create profile
          </Btn>
        )}
        {step === 4 && (
          <div className="acts">
            <Btn onClick={() => nav(`/staff/candidates/${created!.id}`)}>Save as draft</Btn>
            {d.candidateType === 'private' ? (
              <Btn kind="p" icon="check" onClick={() => nav(`/staff/candidates/${created!.id}`)}>
                Finish
              </Btn>
            ) : (
              <Btn kind="p" onClick={() => setStep(5)} disabled={!media.photo}>
                Continue to publish
              </Btn>
            )}
          </div>
        )}
        {step === 5 && <Btn onClick={() => nav(`/staff/candidates/${created!.id}`)}>Publish later</Btn>}
      </div>
    </div>
  );
}

/** Edits an existing profile (all sections at once). */
export async function saveCandidate(id: string, d: CandidateDraft) {
  const b = toBody(d);
  return patch(`/candidates/${id}`, b);
}
