import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CV_COLOURS, CV_LAYOUTS, CvView, DEFAULT_OPTIONS, SAMPLE_CV, type CvOptions, type CvTemplate } from '../../components/cv';
import { CvDownload, type CvDownloadChoice } from '../../components/cvDownload';
import { fileUrl } from '../../lib/api';
import { DocPanel } from '../../components/docpanel';
import { PrivateRequestDetail, REQUEST_DOCS, type PrivateRequest } from '../../components/privateRequest';
import { Avatar, FileButton, FileDrop, LogoImg, SecureImg, SecureVideo } from '../../components/files';
import { DashHead, Delta, FlowBars, MonthBars, Tile } from '../../components/dash';
import { Icon } from '../../components/icons';
import { printInvoice } from '../../components/InvoiceDocument';
import { Btn, Card, Empty, Field, Kpi, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, useDebounced, useEnter, useM, useQ, useToast, Paged, Pager, DateInput } from '../../components/ui';
import { patch, post, put } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ago, date, dateTime, grad, initials, label, money, today } from '../../lib/format';
import { ClientUserEditModal, ClientUserModal, TempPassword } from '../staff/clients';
import { InvoiceView, type InvoiceData } from '../staff/invoices';

interface Overview {
  organisation: { name: string; shortName: string; country: string | null; countryCode: string | null };
  careall: { phone: string | null; email: string | null };
  available: number;
  selected: number;
  active: number;
  readyToTravel: number;
  departed: number;
  awaitingVisa: number;
  openInvoices: number;
  overdueInvoices: number;
  trend: Array<{ month: string; selected: number; departed: number }>;
  byStage: Array<{ code: string; name: string; count: number }>;
  money: Array<{ currency: string; outstanding: string; paidThisYear: string }>;
  recent: any[];
  activity: Array<{ placementId: string; fullName: string; photoFileId: string | null; stageName: string; outcome: string; at: string }>;
}

/** One colour per stage, used for the stage dots, the donut and its legend. */
export const STAGE_TONE: Record<string, string> = {
  selected: 'cyan', visa_agreement: 'blue', lmis_contract: 'blue', medical: 'pink', police: 'amber', embassy: 'amber',
  authentication: 'amber', insurance: 'amber', ticket: 'orange', departed: 'violet', arrived: 'green',
};
const tone = (stage: string) => STAGE_TONE[stage] ?? 'indigo';

/** What happens next for a selection, from the client's side. `you` marks a step the client has to take. */
function nextAction(s: any): { text: string; you: boolean } {
  if (['selected', 'visa_received'].includes(s.status) && !s.hasVisa) return { text: 'Upload visa', you: true };
  if (['selected', 'visa_received'].includes(s.status) && !s.hasAgreement) return { text: 'Upload agreement', you: true };
  if (s.status === 'departed') return { text: 'On the way', you: false };
  if (s.status === 'arrived') return { text: 'Arrived', you: false };
  if (['selected', 'visa_received', 'processing'].includes(s.status)) return { text: 'With Careall', you: false };
  return { text: label(s.status), you: false };
}

export function PortalHome() {
  const q = useQ<Overview>(['portal-overview'], '/portal/overview');
  const { user } = useAuth();
  const nav = useNavigate();
  const ref = useEnter(q.data);
  const first = user?.fullName.split(' ')[0];
  return (
    <div ref={ref} className="pd pp" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <DashHead
        wave
        name={first}
        context={[user?.organisation?.name, user?.partner?.name, q.data?.organisation.country].filter(Boolean).join(' · ') || undefined}
      >
        <button type="button" className="btn" onClick={() => nav('/portal/selections')}>
          <Icon n="selections" size="sm" /> My selections
        </button>
        <button type="button" className="btn p" onClick={() => nav('/portal/candidates')}>
          <Icon n="users" size="sm" /> Browse candidates{q.data ? <span className="ph-count">{q.data.available}</span> : null}
        </button>
      </DashHead>
      <Loading q={q}>
        {() => {
          const o = q.data!;
          const sel = o.trend.map((m) => m.selected);
          const dep = o.trend.map((m) => m.departed);
          const thisMonth = (xs: number[]) => xs[xs.length - 1] ?? 0;
          const lastMonth = (xs: number[]) => xs[xs.length - 2] ?? 0;
          const total = o.byStage.reduce((n, x) => n + x.count, 0);
          // The company phone setting may hold several numbers; the call button uses the first.
          const phone = o.careall.phone?.split(/[,;/]/)[0]?.trim() || null;
          return (
            <>
              <div className="pd-tiles">
                <Tile tone="blue" icon="users" value={o.active} label="In progress">
                  {o.awaitingVisa ? <><b>{o.awaitingVisa}</b> waiting for your visa</> : 'Nothing waiting on you'}
                </Tile>
                <Tile tone="green" icon="checkCircle" value={o.selected} label="Selected"><Delta now={thisMonth(sel)} before={lastMonth(sel)} /> this month vs last</Tile>
                <Tile tone="violet" icon="plane" value={o.readyToTravel} label="Ready to travel">At the ticket stage</Tile>
                <Tile tone="orange" icon="out" value={o.departed} label="Departed"><Delta now={thisMonth(dep)} before={lastMonth(dep)} /> this month vs last</Tile>
              </div>
              <div className="pp-row3">
                <Card title="My candidates" actions={<Link className="btn sm s" to="/portal/selections">View all <Icon n="arrowRight" size="sm" /></Link>}>
                  {o.recent.length === 0 ? (
                    <Empty icon="users" title="You have not selected anyone yet"><Link to="/portal/candidates">Browse candidates</Link></Empty>
                  ) : (
                    <div className="pd-list">
                      {o.recent.map((s) => {
                        const a = nextAction(s);
                        return (
                          <div key={s.id} className="pd-row" onClick={() => nav(`/portal/selections/${s.id}`)}>
                            <span className={`av ${grad(s.fullName)}`}><SecureImg id={s.photoFileId} alt={s.fullName} fallback={initials(s.fullName)} /></span>
                            <div className="pd-who">
                              <b>{s.fullName}</b>
                              <span className="mut">{s.refNo}{s.partner ? ` · ${s.partner}` : ''}</span>
                            </div>
                            <span className={`pd-stage tone-${s.status === 'departed' || s.status === 'arrived' ? tone(s.status) : tone(s.stage)}`}><i />{s.status === 'departed' || s.status === 'arrived' ? label(s.status) : s.stageName}</span>
                            <Link className={`pd-next ${a.you ? 'you' : ''}`} to={`/portal/selections/${s.id}`} onClick={(e) => e.stopPropagation()}>{a.text}</Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
                <MonthBars trend={o.trend} />
                <Card title="Recent activity">
                  {o.activity.length === 0 ? (
                    <p className="mut" style={{ margin: 0 }}>Nothing yet.</p>
                  ) : (
                    <div className="pd-feed pp-timeline">
                      {o.activity.slice(0, 5).map((e, i) => (
                        <Link key={i} to={`/portal/selections/${e.placementId}`} className="pd-feed-row">
                          <span className={`av ${grad(e.fullName)}`}><SecureImg id={e.photoFileId} alt={e.fullName} fallback={initials(e.fullName)} /></span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="pd-feed-t"><b>{e.fullName}</b></div>
                            <div className="pd-feed-sub">{e.outcome === 'done' ? 'Reached' : `${label(e.outcome)} at`} <span className="pd-feed-s">{e.stageName}</span> · {ago(e.at)}</div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
              <div className="g2">
                <Card title="Account summary" actions={<Link className="btn sm s" to="/portal/invoices">View invoices <Icon n="arrowRight" size="sm" /></Link>}>
                    {o.money.length === 0 ? (
                      <p className="mut" style={{ margin: 0 }}>No invoices yet.</p>
                    ) : (
                      o.money.map((m) => (
                        <div key={m.currency} className="pp-money">
                          <div className="pp-money-col">
                            <span className="pp-money-ic orange"><Icon n="coins" /></span>
                            <div>
                              <b className={Number(m.outstanding) > 0 ? 'pp-owed' : ''}>{money(m.outstanding, m.currency)}</b>
                              <span>Outstanding{o.overdueInvoices ? <> · <em className="pp-overdue">{o.overdueInvoices} overdue</em></> : null}</span>
                            </div>
                          </div>
                          <div className="pp-money-col">
                            <span className="pp-money-ic green"><Icon n="stack" /></span>
                            <div>
                              <b>{money(m.paidThisYear, m.currency)}</b>
                              <span>Paid this year</span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </Card>
                <div className="pd-help" data-a>
                  <span className="pd-help-ic"><Icon n="headset" /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>Need help?</b>
                    <span>The Careall team is here for you.</span>
                  </div>
                  <div className="acts">
                    {phone && <a className="btn pd-help-btn sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Icon n="chat" size="sm" /> {phone}</a>}
                    {o.careall.email && <a className="btn pd-help-ghost sm" href={`mailto:${o.careall.email}`}><Icon n="mail" size="sm" /> Email</a>}
                  </div>
                </div>
              </div>
            </>
          );
        }}
      </Loading>
    </div>
  );
}

function SelectionRow({ s }: { s: any }) {
  const nav = useNavigate();
  return (
    <div className="line-it" style={{ alignItems: 'center', cursor: 'pointer' }} onClick={() => nav(`/portal/selections/${s.id}`)}>
      <span className={`av ${grad(s.fullName)}`}><SecureImg id={s.photoFileId} alt={s.fullName} fallback={initials(s.fullName)} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{s.fullName}</b>
        <div className="mut" style={{ fontSize: 12 }}>{s.refNo} · {s.stageName}{s.partner ? ` · ${s.partner}` : ''}</div>
      </div>
      {s.lmisStatus && <span className="pill vi">{label(s.lmisStatus)}</span>}
      {s.status === 'selected' && !s.hasVisa ? <span className="pill wa">Upload visa</span> : <Pill s={s.status} />}
    </div>
  );
}

export function PortalCandidates() {
  const [f, setF] = useState({ q: '', religion: '', minAge: '', maxAge: '', experienced: '' });
  const dq = useDebounced(f.q);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(24);
  // Any filter change starts again from the first page.
  useEffect(() => setPage(0), [dq, f.religion, f.minAge, f.maxAge, f.experienced]);
  const list = useQ<{ total: number; items: Array<{ id: string; refNo: string; fullName: string; age: number; religion: string | null; maritalStatus: string | null; experienceYears: number; skills: string[]; photoFileId: string | null }> }>(['portal-candidates'], '/portal/candidates', { q: dq, religion: f.religion, minAge: f.minAge, maxAge: f.maxAge, experienced: f.experienced, offset: page * size, limit: size });
  const nav = useNavigate();
  const ref = useEnter(list.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Browse candidates" sub={list.data ? `${list.data.total} candidates available to you right now` : 'Candidates published for your country'} />
      <div className="toolbar" data-a>
        <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Name, ref or skill" />
        <Select className="inp" value={f.religion} onChange={(v) => setF({ ...f, religion: v })} aria-label="Religion" placeholder="Any religion" options={[{ value: 'muslim', label: 'Muslim' }, { value: 'christian', label: 'Christian' }, { value: 'other', label: 'Other' }]} />
        <Select className="inp" value={f.experienced} onChange={(v) => setF({ ...f, experienced: v })} aria-label="Experience" placeholder="Any experience" options={[{ value: 'yes', label: 'Experienced abroad' }, { value: 'no', label: 'First time' }]} />
        <input className="inp" style={{ minWidth: 90, width: 90 }} type="number" placeholder="Min age" value={f.minAge} onChange={(e) => setF({ ...f, minAge: e.target.value })} />
        <input className="inp" style={{ minWidth: 90, width: 90 }} type="number" placeholder="Max age" value={f.maxAge} onChange={(e) => setF({ ...f, maxAge: e.target.value })} />
      </div>
      <Loading q={list}>
        {() =>
          list.data!.items.length === 0 ? (
            <Card><Empty icon="users" title="No candidates match">New candidates are published regularly.</Empty></Card>
          ) : (
            <div className="cg">
              {list.data!.items.map((c) => (
                <div key={c.id} className="cc" data-a>
                  <div className={`im ${grad(c.fullName)}`} onClick={() => nav(`/portal/candidates/${c.id}`)}>
                    <SecureImg id={c.photoFileId} alt={c.fullName} fallback={initials(c.fullName)} />
                  </div>
                  <div className="bd2">
                    <b style={{ fontSize: 16 }}>{c.fullName}</b>
                    <span className="mut">{c.refNo} · {c.age} years · {label(c.religion)}</span>
                    <div>{c.skills.slice(0, 4).map((s) => <span key={s} className="tg">{s}</span>)}</div>
                    <span className="mut" style={{ fontSize: 12.5 }}>{c.experienceYears ? `${c.experienceYears} years abroad` : 'First time abroad'}</span>
                    <Btn kind="p" small onClick={() => nav(`/portal/candidates/${c.id}`)}>View CV</Btn>
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </Loading>
      {list.data && <Pager page={page} size={size} total={list.data.total} onPage={(p) => (setPage(p), window.scrollTo({ top: 0, behavior: 'smooth' }))} onSize={(n) => (setSize(n), setPage(0))} />}
    </div>
  );
}

export function PortalCandidate() {
  const { id } = useParams();
  const q = useQ<any>(['portal-candidate', id], `/portal/candidates/${id}`);
  const tpl = useQ<(CvTemplate & { isOwn?: boolean }) | null>(['cv-template'], '/portal/cv-template');
  const skills = useQ<Array<{ name: string }>>(['skills'], '/skills');
  const { can, user } = useAuth();
  const nav = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [dl, setDl] = useState<CvDownloadChoice | null>(null);
  const sel = useM(() => post<{ placementId: string }>(`/portal/candidates/${id}/select`, {}), { ok: 'Selected. Upload the visa and agreement next.', invalidate: [['portal-candidates'], ['portal-overview']], onDone: (r) => nav(`/portal/selections/${r.placementId}`) });
  const ref = useEnter(q.data?.id);
  return (
    <Loading q={q}>
      {() => {
        const c = q.data;
        const t: CvTemplate = tpl.data?.isOwn ? (tpl.data as CvTemplate) : { layout: 'form', primaryColor: tpl.data?.primaryColor ?? '#1E3A8A', displayName: user?.organisation?.name ?? 'Careall', contactLine: null, footerText: null, logoUrl: null };
        // What goes into the download: the template's choice until changed in the dialog.
        const base = { ...DEFAULT_OPTIONS, ...(t.options ?? {}) };
        const choice = dl ?? { passportCopy: base.passportCopy, showFullPhoto: base.showFullPhoto };
        const tt: CvTemplate = { ...t, options: { ...base, ...choice } };
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint" data-a><Link to="/portal/candidates">Browse candidates</Link> / {c.refNo}</div>
            <div className="acts noprint" data-a>
              {c.placementId ? (
                <Link className="btn g" to={`/portal/selections/${c.placementId}`}><Icon n="check" size="sm" /> Selected by you</Link>
              ) : (
                can('portal', 'create') && <Btn kind="p" icon="check" onClick={() => setConfirm(true)}>Select this candidate</Btn>
              )}
              <CvDownload c={c} value={choice} onChange={setDl} />
              <Link className="btn s" to="/portal/cv-template">Edit my CV template</Link>
            </div>
            <CvView t={tt} c={c} allSkills={(skills.data ?? []).map((s) => s.name)} />
            {c.media.intro_video && (
              <Card title="Introduction video" className="noprint">
                <div style={{ maxWidth: 560 }}><SecureVideo id={c.media.intro_video} /></div>
              </Card>
            )}
            {c.media.full_photo && (
              <Card title="Full-length photo" className="noprint">
                <div style={{ maxWidth: 280, borderRadius: 16, overflow: 'hidden' }}><SecureImg id={c.media.full_photo} alt="Full-length photo" /></div>
              </Card>
            )}
            {confirm && (
              <Modal title={`Select ${c.fullName}?`} onClose={() => setConfirm(false)} footer={<><Btn onClick={() => setConfirm(false)}>Cancel</Btn><Btn kind="p" busy={sel.isPending} onClick={() => sel.mutate(undefined)}>Yes, select</Btn></>}>
                <p>The candidate is reserved for you as soon as you confirm and is hidden from other clients. Next, upload the visa and the signed agreement.</p>
              </Modal>
            )}
          </div>
        );
      }}
    </Loading>
  );
}

export function PortalSelections() {
  const q = useQ<any[]>(['portal-selections'], '/portal/selections');
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="My selections" sub="Track each candidate from selection to arrival." />
      <Card>
        <Loading q={q}>
          {() => (q.data!.length === 0 ? <Empty icon="clip" title="No selections yet"><Link to="/portal/candidates">Browse candidates</Link></Empty> : <Paged items={q.data!} size={25}>{(rows) => <>{rows.map((s) => <SelectionRow key={s.id} s={s} />)}</>}</Paged>)}
        </Loading>
      </Card>
    </div>
  );
}

export function PortalSelection() {
  const { id } = useParams();
  const q = useQ<any>(['portal-selection', id], `/portal/selections/${id}`);
  const { can } = useAuth();
  const [cancel, setCancel] = useState(false);
  const [visaNo, setVisaNo] = useState('');
  const reload = () => q.refetch();
  const ref = useEnter(q.data?.status);
  const cancelM = useM((reason: string) => post(`/portal/selections/${id}/cancel`, { reason }), { ok: 'Selection cancelled', onDone: () => (setCancel(false), reload()) });
  const visa = useM((fileId: string) => post(`/portal/selections/${id}/visa`, { fileId, visaNumber: visaNo || null }), { ok: 'Visa uploaded. Careall has been notified.', onDone: reload });
  const agr = useM((fileId: string) => post(`/portal/selections/${id}/agreement`, { fileId }), { ok: 'Agreement uploaded', onDone: reload });
  return (
    <Loading q={q}>
      {() => {
        const s = q.data;
        const live = ['selected', 'visa_received', 'processing'].includes(s.status);
        return (
          <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="crumb" data-a><Link to="/portal/selections">My selections</Link> / {s.candidate.refNo}</div>
            <section className="hero phead" data-a style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              <Avatar name={s.candidate.fullName ?? 'Candidate'} fileId={s.candidate.media?.photo ?? null} size="xl" />
              <div style={{ flex: 1, minWidth: 200 }}>
                <h1>{s.candidate.fullName ?? 'Candidate'}</h1>
                <p>{s.candidate.refNo} · selected {date(s.selectedAt)}</p>
                <div className="acts" style={{ marginTop: 10, alignItems: 'center' }}>
                  <Pill s={s.status} />
                  {s.stageName && <span className="pill in">{s.stageName}</span>}
                </div>
              </div>
              <div className="acts">
                {s.candidate.fullName && <Link className="btn s" to={`/portal/candidates/${s.candidate.id}`}><Icon n="doc" size="sm" /> CV</Link>}
                {s.status === 'selected' && can('portal', 'delete') && <Btn kind="d" icon="x" onClick={() => setCancel(true)}>Cancel selection</Btn>}
              </div>
            </section>
            {s.cancelReason && <div className="card" style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger)', color: 'var(--danger)' }}><b>{label(s.status)}:</b> {s.cancelReason}</div>}
            {(live || s.clientDocs?.visa || s.clientDocs?.agreement) && (
              <Card title="Your documents" actions={<span className="mut"><Icon n="lock" size="sm" /> Encrypted on upload</span>}>
                <div className="docpair">
                  <DocPanel
                    title="Visa"
                    doc={s.clientDocs?.visa ?? null}
                    canUpload={live && can('portal', 'create')}
                    busy={visa.isPending}
                    onSubmit={(fid) => visa.mutateAsync(fid)}
                    extra={<Field label="Visa number (optional)"><input value={visaNo} onChange={(e) => setVisaNo(e.target.value)} /></Field>}
                  />
                  <DocPanel
                    title="Signed agreement"
                    doc={s.clientDocs?.agreement ?? null}
                    canUpload={live && can('portal', 'create')}
                    busy={agr.isPending}
                    onSubmit={(fid) => agr.mutateAsync(fid)}
                  />
                </div>
                <p className="mut" style={{ fontSize: 12.5, marginBottom: 0 }}>Careall checks each document and marks it verified, or tells you what to fix.</p>
              </Card>
            )}
            <div className="g2">
              <Card title="Progress">
                <div className="tl">
                  {s.timeline.map((t: any) => (
                    <div key={t.code} className={`t ${t.state === 'done' ? 'dn' : t.state === 'skipped' ? 'sk' : t.state === 'current' ? 'cur' : ''}`}>
                      <span className="d">{t.state === 'done' && <Icon n="check" size="sm" />}</span>
                      <b style={{ fontWeight: t.state === 'current' ? 800 : 600 }}>{t.name}</b>
                      <span className="tm">{t.at ? date(t.at) : ''}</span>
                    </div>
                  ))}
                </div>
              </Card>
              <Card title="LMIS">
                {s.lmis.length === 0 ? <Empty icon="clock" title="Not submitted to LMIS yet" /> : (
                  <div className="tl">
                    {s.lmis.map((l: any) => (
                      <div key={l.status} className="t dn">
                        <span className="d"><Icon n="check" size="sm" /></span>
                        <b>{label(l.status)}</b>
                        <span className="tm">{dateTime(l.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="kv" style={{ marginTop: 14 }}>
                  <span>Expected travel</span><b>{date(s.expectedTravelDate)}</b>
                  <span>Travelled</span><b>{date(s.travelDate)}</b>
                  <span>Flight</span><b>{s.flightDetails ?? '–'}</b>
                  <span>Guarantee</span><b>{s.guaranteeEndsOn ? `until ${date(s.guaranteeEndsOn)}` : `${s.guaranteeMonths} months from arrival`}</b>
                </div>
              </Card>
            </div>
            <div className="g2">
              <Card title="Documents">
                {s.documents.length === 0 ? <Empty icon="file" title="No documents yet" /> : s.documents.map((d: any) => (
                  <div key={d.id} className="line-it" style={{ alignItems: 'center' }}>
                    <span style={{ flex: 1 }}>{d.typeName}</span>
                    <Pill s={d.status} />
                    <FileButton id={d.fileId} />
                  </div>
                ))}
              </Card>
              <Card title="Invoice">
                {s.invoice ? (
                  <Link to={`/portal/invoices/${s.invoice.id}`} className="line-it" style={{ color: 'inherit', alignItems: 'center' }}>
                    <b style={{ flex: 1 }}>{s.invoice.invoiceNo}</b>
                    <Pill s={s.invoice.status} />
                    <span>{money(s.invoice.total)}</span>
                  </Link>
                ) : (
                  <Empty icon="doc" title="No invoice yet" />
                )}
              </Card>
            </div>
            {cancel && <ReasonModal title="Cancel this selection" action="Cancel selection" busy={cancelM.isPending} onClose={() => setCancel(false)} onSubmit={(r) => cancelM.mutate(r)}><p className="mut">The candidate becomes available to other clients again.</p></ReasonModal>}
          </div>
        );
      }}
    </Loading>
  );
}

export function PortalInvoices() {
  const q = useQ<any[]>(['portal-invoices'], '/portal/invoices');
  const nav = useNavigate();
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Invoices" sub="Quote the invoice number with your transfer." />
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? <Empty icon="doc" title="No invoices yet" /> : (
              <Paged items={q.data!} size={25}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Invoice</th><th>Candidate</th><th>Issued</th><th>Due</th><th>Status</th><th className="r">Total</th></tr></thead>
                      <tbody>
                        {rows.map((i) => (
                          <tr key={i.id} className="cl" onClick={() => nav(`/portal/invoices/${i.id}`)}>
                            <td><b>{i.invoice_no}</b></td><td>{i.candidateName} <span className="mut">{i.ref_no}</span></td><td>{date(i.issue_date)}</td><td>{date(i.due_date)}</td><td><Pill s={i.status} />{i.clientReportedPaidAt && <span className="pill ok" style={{ marginLeft: 6 }}>Payment reported</span>}</td><td className="r"><b>{money(i.total, i.currency)}</b></td>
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

export function PortalInvoice() {
  const { id } = useParams();
  const q = useQ<InvoiceData>(['portal-invoice', id], `/portal/invoices/${id}`);
  const [paying, setPaying] = useState(false);
  return (
    <Loading q={q}>
      {() => {
        const i = q.data!;
        const open = i.status === 'sent';
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="acts noprint">
              <Link className="btn" to="/portal/invoices"><Icon n="left" size="sm" /> Invoices</Link>
              {open && !i.clientPaidAt && <Btn kind="g" icon="check" onClick={() => setPaying(true)}>Mark as paid</Btn>}
              <Btn icon="print" onClick={() => printInvoice(i.invoiceNo)}>Print or save PDF</Btn>
            </div>
            {open && i.clientPaidAt && (
              <div className="cvf-pos noprint" style={{ borderRadius: 12 }}>
                <b>You reported this invoice as paid</b> on {date(i.clientPaidOn ?? '')}
                {i.clientPaidRef ? ` (ref ${i.clientPaidRef})` : ''}. Careall will confirm once the payment is received.
              </div>
            )}
            <InvoiceView i={i} />
            {paying && <MarkPaidModal i={i} onClose={() => setPaying(false)} onDone={() => (setPaying(false), q.refetch())} />}
          </div>
        );
      }}
    </Loading>
  );
}

/** The client tells Careall they have paid (the transfer happens outside the app). */
function MarkPaidModal({ i, onClose, onDone }: { i: InvoiceData; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ paidOn: today(), reference: '' });
  const m = useM(() => post(`/portal/invoices/${i.id}/paid`, { paidOn: v.paidOn, reference: v.reference.trim() || null }), {
    ok: 'Thank you. Careall has been told and will confirm the payment.',
    invalidate: [['portal-invoices']],
    onDone,
  });
  return (
    <Modal
      title={`Mark ${i.invoiceNo} as paid`}
      onClose={onClose}
      footer={
        <>
          <Btn type="button" onClick={onClose}>Cancel</Btn>
          <Btn type="button" kind="g" icon="check" busy={m.isPending} disabled={!v.paidOn} onClick={() => m.mutate(undefined)}>Tell Careall it is paid</Btn>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="mut" style={{ margin: 0 }}>Payments are made outside this app. This tells Careall you have paid {money(i.total, i.currency)}; the invoice shows as paid once Careall confirms it.</p>
        <Field label="Date you paid">
          <DateInput value={v.paidOn} max={today()} min={i.issueDate} onChange={(e) => setV({ ...v, paidOn: e.target.value })} />
        </Field>
        <Field label="Transfer reference" hint="Optional: bank reference or receipt number">
          <input value={v.reference} maxLength={200} onChange={(e) => setV({ ...v, reference: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

const EMPTY_PRIVATE = { candidateName: '', candidatePhone: '', passportNumber: '', sponsorName: '', sponsorPhone: '', notes: '', passportFileId: '', visaFileId: '', agreementFileId: '', labourIdNumber: '' };

export function PortalPrivate() {
  const q = useQ<PrivateRequest[]>(['portal-private'], '/portal/private-requests');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [v, setV] = useState(EMPTY_PRIVATE);
  const { can } = useAuth();
  const m = useM(
    () =>
      post('/portal/private-requests', {
        candidateName: v.candidateName,
        candidatePhone: v.candidatePhone.trim(),
        passportNumber: v.passportNumber.trim(),
        sponsorName: v.sponsorName,
        sponsorPhone: v.sponsorPhone || null,
        notes: v.notes || null,
        passportFileId: v.passportFileId,
        visaFileId: v.visaFileId || null,
        agreementFileId: v.agreementFileId || null,
        labourIdNumber: v.labourIdNumber.trim() || null,
      }),
    { ok: 'Request sent to Careall', onDone: () => (setOpen(false), setV(EMPTY_PRIVATE), q.refetch()) },
  );
  const ref = useEnter(q.data);
  const shown = view ? q.data?.find((r) => r.id === view) : undefined;
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Private requests" sub="Ask Careall to process a specific person your sponsor has asked for. Attach the passport copy and, where available, the visa and agreement, and give the Labour ID number.">
        {can('portal', 'create') && <Btn kind="p" icon="plus" onClick={() => setOpen(true)}>New request</Btn>}
      </PageHead>
      <Card>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? <Empty icon="heart" title="No private requests" /> : <Paged items={q.data!} size={25}>{(rows) => <>{rows.map((r) => (
              <div key={r.id} className="line-it" style={{ alignItems: 'center', cursor: 'pointer' }} onClick={() => setView(r.id)}>
                <div style={{ flex: 1 }}>
                  <b>{r.candidateName}</b>
                  <div className="mut" style={{ fontSize: 12 }}>Passport {r.passportNumber ?? '–'} · Sponsor: {r.sponsorName} · sent {date(r.createdAt)} · {REQUEST_DOCS.filter((d) => r[d.key]).length} of {REQUEST_DOCS.length} documents</div>
                </div>
                <Pill s={r.status} />
                <Btn small kind="s" icon="eye" onClick={(e) => (e.stopPropagation(), setView(r.id))}>Details</Btn>
                {r.placementId && <Link className="btn sm s" to={`/portal/selections/${r.placementId}`} onClick={(e) => e.stopPropagation()}>Track</Link>}
              </div>
            ))}</>}</Paged>
          }
        </Loading>
      </Card>
      {shown && <PrivateRequestDetail r={shown} clientCanEdit={can('portal', 'create')} onChanged={() => q.refetch()} onClose={() => setView(null)} />}
      {open && (
        <Modal
          title="New private request"
          onClose={() => setOpen(false)}
          footer={
            <Btn kind="p" busy={m.isPending} disabled={!v.candidateName.trim() || !v.candidatePhone.trim() || !v.passportNumber.trim() || !v.sponsorName.trim() || !v.passportFileId} onClick={() => m.mutate(undefined)}>
              Send
            </Btn>
          }
        >
          <p className="mut"><Icon n="lock" size="sm" /> Names, passport, phone, Labour ID and documents are encrypted.</p>
          <div className="fg">
            <Field label="Candidate name"><input value={v.candidateName} onChange={(e) => setV({ ...v, candidateName: e.target.value })} /></Field>
            <Field label="Candidate's phone"><input value={v.candidatePhone} inputMode="tel" maxLength={40} onChange={(e) => setV({ ...v, candidatePhone: e.target.value })} /></Field>
            <Field label="Passport number"><input value={v.passportNumber} onChange={(e) => setV({ ...v, passportNumber: e.target.value.toUpperCase() })} /></Field>
            <Field label="Sponsor name"><input value={v.sponsorName} onChange={(e) => setV({ ...v, sponsorName: e.target.value })} /></Field>
            <Field label="Sponsor's phone"><input value={v.sponsorPhone} onChange={(e) => setV({ ...v, sponsorPhone: e.target.value })} /></Field>
            <Field label="Labour ID number (optional)"><input value={v.labourIdNumber} maxLength={40} onChange={(e) => setV({ ...v, labourIdNumber: e.target.value })} /></Field>
            <Field label="Notes" span><textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
          </div>
          <h4 style={{ margin: '14px 0 8px' }}>Documents</h4>
          <div className="fg">
            {REQUEST_DOCS.map((d) => (
              <FileDrop
                key={d.key}
                kind="document"
                accept="image/*,application/pdf"
                label={d.required ? `${d.label} (required)` : `${d.label} (optional)`}
                previewId={v[d.key] || null}
                onUploaded={(id) => setV((x) => ({ ...x, [d.key]: id }))}
              />
            ))}
          </div>
          {(!v.passportFileId || !v.candidateName.trim() || !v.candidatePhone.trim() || !v.passportNumber.trim() || !v.sponsorName.trim()) && <p className="mut" style={{ fontSize: 12, marginTop: 8 }}>Fill in the candidate's name, phone and passport number, the sponsor's name, and upload the passport copy to send the request.</p>}
        </Modal>
      )}
    </div>
  );
}

export function PortalTemplate() {
  const q = useQ<any>(['cv-template'], '/portal/cv-template');
  const sample = useQ<any>(['portal-candidates', 'sample'], '/portal/candidates', { limit: 1 });
  const first = sample.data?.items?.[0]?.id;
  const cand = useQ<any>(['portal-candidate', first], first ? `/portal/candidates/${first}` : null);
  const skills = useQ<Array<{ name: string }>>(['skills'], '/skills');
  const { user, can } = useAuth();
  const [v, setV] = useState<any>(null);
  const own = Boolean(q.data?.isOwn);
  const t = v ?? (q.data
    ? {
        name: q.data.name,
        layout: own ? q.data.layout : 'form',
        primaryColor: q.data.primaryColor,
        displayName: own ? q.data.displayName : (user?.organisation?.name ?? ''),
        contactLine: own ? q.data.contactLine ?? '' : '',
        footerText: own ? q.data.footerText ?? '' : '',
        logoFileId: own ? q.data.logoFileId : null,
        logoUrl: own ? q.data.logoUrl : null,
        options: { ...DEFAULT_OPTIONS, ...(own ? q.data.options ?? {} : {}) },
      }
    : null);
  const set = (p: any) => setV({ ...t, ...p });
  const setO = (p: Partial<CvOptions>) => set({ options: { ...t.options, ...p } });
  const toast = useToast();
  const m = useM(
    () => put('/portal/cv-template', { name: t.name || 'Our CV', layout: t.layout, primaryColor: t.primaryColor, displayName: t.displayName, contactLine: t.contactLine || null, footerText: t.footerText || null, logoFileId: t.logoFileId || null, options: t.options }),
    { ok: 'CV template saved. Every CV now uses it.', invalidate: [['cv-template']], onDone: () => setV(null) },
  );
  const allSkills = (skills.data ?? []).map((s) => s.name);
  const preview = cand.data ?? SAMPLE_CV;
  const field = (k: keyof CvOptions, l: string, ph = '') => (
    <Field label={l}>
      <input value={String(t.options[k] ?? '')} placeholder={ph} onChange={(e) => setO({ [k]: e.target.value } as Partial<CvOptions>)} />
    </Field>
  );
  return (
    <Loading q={q}>
      {() =>
        !t ? null : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <PageHead title="CV template" sub="Pick a standard layout, add your letterhead and colour. Every CV you open, print or download uses it.">
              {v && <Btn onClick={() => setV(null)}>Discard changes</Btn>}
              {can('portal', 'edit') && <Btn kind="p" icon="check" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save template</Btn>}
            </PageHead>
            <Card title="1. Choose a layout">
              <div className="tpl-gal">
                {CV_LAYOUTS.map((l) => (
                  <button key={l.id} type="button" className={`tpl ${t.layout === l.id ? 'on' : ''}`} onClick={() => set({ layout: l.id })} aria-pressed={t.layout === l.id}>
                    <div className="thumb">
                      <CvView t={{ ...t, layout: l.id }} c={SAMPLE_CV} allSkills={allSkills} />
                    </div>
                    <b>{l.name}</b>
                    <small>{l.hint}</small>
                  </button>
                ))}
              </div>
            </Card>
            <div className="g21">
              <Card title="Preview" actions={<span className="mut">A4 · {cand.data ? `using ${preview.refNo}` : 'sample candidate'}</span>}>
                <CvView t={t} c={preview} allSkills={allSkills} />
              </Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <Card title="2. Letterhead">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <Field label="Company name"><input value={t.displayName} onChange={(e) => set({ displayName: e.target.value })} /></Field>
                    <Field label="Address"><input value={t.contactLine} onChange={(e) => set({ contactLine: e.target.value })} placeholder="Office, street, city" /></Field>
                    <div className="fg">
                      {field('phone', 'Phone', '+971 …')}
                      {field('email', 'Email', 'office@…')}
                    </div>
                    {field('website', 'Website', 'www.…')}
                    {(t.logoUrl || t.logoFileId) && (
                      <div className="logo-prev">
                        <LogoImg src={t.logoUrl} fileId={t.logoFileId} alt="Your logo" fallback={<Icon n="image" />} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <b>Your logo</b>
                          <div className="mut" style={{ fontSize: 12.5 }}>{t.logoFileId === q.data?.logoFileId ? 'Shown on your CVs.' : 'Save the template to use this logo.'}</div>
                        </div>
                        <Btn small kind="ghost" icon="trash" onClick={() => set({ logoFileId: null, logoUrl: null })}>Remove</Btn>
                      </div>
                    )}
                    <FileDrop
                      kind="logo"
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      label={t.logoUrl || t.logoFileId ? 'Replace logo' : 'Your logo'}
                      hint="PNG or SVG, transparent background"
                      previewId={t.logoFileId}
                      onUploaded={async (id) => {
                        try {
                          set({ logoFileId: id, logoUrl: await fileUrl(id) });
                        } catch (e) {
                          toast((e as Error).message, 'err');
                        }
                      }}
                    />
                  </div>
                </Card>
                <Card title="3. Content">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {field('position', 'Position applied for', 'Domestic worker')}
                    <div className="fg">
                      {field('salary', 'Monthly salary', 'e.g. 1200 AED')}
                      {field('contractPeriod', 'Contract period', 'e.g. 2 years')}
                    </div>
                    <label className="check"><input type="checkbox" checked={t.options.arabic} onChange={(e) => setO({ arabic: e.target.checked })} /> Arabic labels next to English</label>
                    <label className="check"><input type="checkbox" checked={t.options.passportCopy} onChange={(e) => setO({ passportCopy: e.target.checked })} /> Add the passport copy as page 2 (after you select the candidate)</label>
                    <label className="check"><input type="checkbox" checked={t.options.showSkillGrid} onChange={(e) => setO({ showSkillGrid: e.target.checked })} /> Skills as a Yes / No table</label>
                    <label className="check"><input type="checkbox" checked={t.options.showFullPhoto} onChange={(e) => setO({ showFullPhoto: e.target.checked })} /> Show the full-length photo</label>
                    <Field label="Footer note"><input value={t.footerText} onChange={(e) => set({ footerText: e.target.value })} placeholder="Licence no., declaration or slogan" /></Field>
                  </div>
                </Card>
                <Card title="4. Style">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <Field label="Colour">
                      <div className="toolbar">
                        {CV_COLOURS.map(({ hex: c, name }) => (
                          <button key={c} type="button" aria-label={name} title={name} aria-pressed={t.primaryColor === c} onClick={() => set({ primaryColor: c })} style={{ width: 32, height: 32, borderRadius: 10, background: c, border: t.primaryColor === c ? '3px solid #0F172A' : '2px solid #fff', boxShadow: '0 0 0 1px #E4E9F5', cursor: 'pointer' }} />
                        ))}
                        <input type="color" value={t.primaryColor} onChange={(e) => set({ primaryColor: e.target.value.toUpperCase() })} aria-label="Custom colour" />
                      </div>
                    </Field>
                    <Field label="Font">
                      <div className="toolbar">
                        {([['inter', 'Sans'], ['serif', 'Serif'], ['rounded', 'Rounded']] as const).map(([f, n]) => (
                          <button key={f} type="button" className={`chip ${t.options.font === f ? 'on' : ''}`} onClick={() => setO({ font: f })}>{n}</button>
                        ))}
                      </div>
                    </Field>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        )
      }
    </Loading>
  );
}

export function PortalTeam() {
  const q = useQ<any[]>(['portal-team'], '/portal/team');
  const { user, can } = useAuth();
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [temp, setTemp] = useState<{ who: string; password: string } | null>(null);
  const isAdmin = user?.role.code !== 'client_staff';
  const isOrgAdmin = user?.role.code === 'org_admin';
  // A partner admin manages staff in their own office; an organisation admin manages everyone.
  const canEdit = (u: any) => isAdmin && can('portal', 'edit') && (isOrgAdmin || u.role === 'client_staff' || u.id === user?.id);
  const status = useM((u: any) => patch(`/portal/team/${u.id}`, { status: u.status === 'suspended' ? 'active' : 'suspended' }), { ok: 'Saved', onDone: () => q.refetch() });
  const partners = [...new Map((q.data ?? []).filter((u) => u.partnerId).map((u) => [u.partnerId, { id: u.partnerId, name: u.partner }])).values()];
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Team" sub={user?.role.code === 'org_admin' ? 'Everyone in your organisation.' : 'Everyone in your office.'}>
        {isAdmin && can('portal', 'create') && <Btn kind="p" icon="plus" onClick={() => setAdd(true)}>Add member</Btn>}
      </PageHead>
      <Card>
        <Loading q={q}>
          {() =>
            <Paged items={q.data!} size={25}>{(rows) => <>{rows.map((u) => (
              <div key={u.id} className="line-it" style={{ alignItems: 'center' }}>
                <span className={`av ${grad(u.fullName)}`}>{initials(u.fullName)}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{u.fullName}</b> {u.id === user?.id && <span className="mut" style={{ fontSize: 12 }}>(you)</span>}
                  <div className="mut" style={{ fontSize: 12 }}>{u.username} · {u.roleName}{u.partner ? ` · ${u.partner}` : ''}{u.email ? ` · ${u.email}` : ''}</div>
                  <div className="mut" style={{ fontSize: 12 }}>Last sign-in {u.lastLoginAt ? dateTime(u.lastLoginAt) : 'never'}</div>
                </div>
                <Pill s={u.status} />
                {canEdit(u) && <Btn small kind="s" icon="edit" onClick={() => setEdit(u)}>Edit</Btn>}
                {isAdmin && u.id !== user?.id && (isOrgAdmin || u.role !== 'org_admin') && <Btn small kind="ghost" onClick={() => status.mutate(u)}>{u.status === 'suspended' ? 'Activate' : 'Suspend'}</Btn>}
              </div>
            ))}</>}</Paged>
          }
        </Loading>
      </Card>
      {add && <ClientUserModal portal partners={user?.role.code === 'org_admin' ? partners : []} onClose={() => setAdd(false)} onDone={(r) => (setAdd(false), q.refetch(), setTemp({ who: r.username, password: r.temporaryPassword }))} />}
      {edit && (
        <ClientUserEditModal
          portal
          user={edit}
          partners={isOrgAdmin ? partners : []}
          roles={isOrgAdmin ? ['org_admin', 'partner_admin', 'client_staff'] : edit.id === user?.id ? [edit.role] : ['client_staff']}
          onClose={() => setEdit(null)}
          onDone={(r) => (setEdit(null), q.refetch(), r.temporaryPassword && setTemp({ who: r.username, password: r.temporaryPassword }))}
        />
      )}
      {temp && <TempPassword {...temp} onClose={() => setTemp(null)} />}
    </div>
  );
}

export { Select };
