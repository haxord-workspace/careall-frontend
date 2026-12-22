import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ItemHistoryModal } from '../../components/controls';
import { DocPanel, type ClientDoc } from '../../components/docpanel';
import { FileButton, FileDrop } from '../../components/files';
import { Icon } from '../../components/icons';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, Pill, ReasonModal, SearchBox, Select, Tabs, useDebounced, useEnter, useM, useQ, Paged, DateInput, usePagedQ, PageOf } from '../../components/ui';
import { patch, post, put } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { amt, date, dateTime, label, money, today } from '../../lib/format';

const LMIS = ['submitted', 'payment_verified', 'checked', 'verified', 'issued', 'departed'];

interface BoardRow {
  id: string;
  candidateId: string;
  refNo: string;
  fullName: string;
  organisation: string;
  partner: string | null;
  status: string;
  stage: string;
  stageName: string;
  lmisStatus: string | null;
  hasVisa: boolean;
  hasAgreement: boolean;
  selectedAt: string;
  expectedTravelDate: string | null;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProcessingBoard() {
  const [q, setQ] = useState('');
  const [view, setView] = useState<'board' | 'list'>('board');
  const dq = useDebounced(q);
  const list = useQ<BoardRow[]>(['processing'], '/processing', { q: dq });
  const ref = useQ<{ processStages: Array<{ code: string; name: string }> }>(['reference'], '/reference');
  const nav = useNavigate();
  const anim = useEnter(list.data);
  const stages = (ref.data?.processStages ?? []).filter((s) => s.code !== 'arrived');
  return (
    <div ref={anim} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="LMIS board" sub="Every selected candidate, by processing stage. LMIS statuses are recorded by hand with the date shown on LMIS." />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" data-a>
        <div className="w-full sm:flex-1 sm:max-w-md">
          <SearchBox value={q} onChange={setQ} placeholder="Candidate, ref or client" />
        </div>
        <div className="w-full sm:w-auto [&_.tabs]:w-full sm:[&_.tabs]:w-max [&_.tabs_button]:flex-1 sm:[&_.tabs_button]:flex-none">
          <Tabs value={view} onChange={setView} items={[['board', 'Board'], ['list', 'List']]} />
        </div>
      </div>
      <Loading q={list}>
        {() =>
          list.data!.length === 0 ? (
            <Card>
              <Empty icon="plane" title="No candidates in processing">When a client selects a candidate, the candidate appears here.</Empty>
            </Card>
          ) : view === 'board' ? (
            <div
              role="region"
              aria-label="LMIS board"
              tabIndex={0}
              className="-mx-4 flex min-h-[480px] snap-x snap-mandatory items-stretch gap-4 overflow-x-auto px-4 pb-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:px-0 lg:h-[calc(100dvh-var(--header-h)-17rem)] lg:snap-none"
              data-a
            >
              {stages.map((s) => {
                const items = list.data!.filter((r) => r.stage === s.code);
                const headingId = `lane-head-${s.code}`;
                return (
                  <section
                    key={s.code}
                    aria-labelledby={headingId}
                    className="flex h-full w-[86vw] max-w-[320px] shrink-0 snap-start flex-col rounded-2xl border border-border bg-surface-2/60 sm:w-72 xl:w-80 dark:bg-surface-2/40"
                  >
                    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <h3 id={headingId} className="truncate text-sm font-semibold text-text">
                        {s.name}
                      </h3>
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-medium tabular-nums ${
                          items.length > 0
                            ? 'bg-primary/10 text-primary'
                            : 'border border-border bg-card text-muted'
                        }`}
                      >
                        {items.length}
                      </span>
                    </header>
                    <div className="flex-1 space-y-3 overflow-y-auto p-3">
                      {items.length === 0 ? (
                        <div className="flex h-full min-h-[160px] items-center justify-center rounded-xl border border-dashed border-border p-4">
                          <Icon n="plane" className="h-5 w-5 text-muted/60" />
                        </div>
                      ) : (
                        items.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => nav(`/staff/processing/${r.id}`)}
                            className="w-full cursor-pointer rounded-xl border border-border bg-card p-3 text-left shadow-none transition-colors duration-150 hover:border-primary/40 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:shadow-none"
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                                {initialsOf(r.fullName)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold text-text">{r.fullName}</div>
                                <div className="truncate text-xs text-muted">
                                  {r.refNo} · {r.organisation}
                                </div>
                              </div>
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {r.lmisStatus ? (
                                <span className="pill in">{label(r.lmisStatus)}</span>
                              ) : (
                                <span className="pill mu">No LMIS yet</span>
                              )}
                              {!r.hasVisa && <span className="pill wa">Visa due</span>}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <Card flat>
              <Paged items={list.data!} size={25}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead>
                        <tr>
                          <th>Candidate</th>
                          <th>Client</th>
                          <th>Stage</th>
                          <th>LMIS</th>
                          <th>Visa</th>
                          <th>Selected</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id} className="cl" onClick={() => nav(`/staff/processing/${r.id}`)}>
                            <td>
                              <b>{r.fullName}</b>
                              <div className="mut" style={{ fontSize: 12 }}>{r.refNo}</div>
                            </td>
                            <td>{r.organisation}{r.partner ? ` · ${r.partner}` : ''}</td>
                            <td>{r.stageName}</td>
                            <td>{r.lmisStatus ? <span className="pill vi">{label(r.lmisStatus)}</span> : '–'}</td>
                            <td>{r.hasVisa ? <span className="pill ok">Received</span> : <span className="pill wa">Waiting</span>}</td>
                            <td>{date(r.selectedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Paged>
            </Card>
          )
        }
      </Loading>
    </div>
  );
}

interface PDetail {
  id: string;
  status: string;
  currentStage: string;
  isPrivate: boolean;
  selectedAt: string;
  visaFileId: string | null;
  visaNumber: string | null;
  agreementFileId: string | null;
  clientDocs?: { visa: ClientDoc | null; agreement: ClientDoc | null };
  expectedTravelDate: string | null;
  travelDate: string | null;
  flightDetails: string | null;
  arrivedAt: string | null;
  arrivalConfirmedBy: string | null;
  guaranteeMonths: number;
  guaranteeEndsOn: string | null;
  cancelReason: string | null;
  organisation: { id: string; name: string; shortName: string };
  partner: { id: string; name: string } | null;
  candidate: { id: string; refNo: string; fullName: string; lmisId: string | null; passportNumber: string | null; passportExpiry: string | null };
  lmisRecord: null | Record<string, string | null>;
  lmisEvents: Array<{ id: string; status: string; occurredAt: string; note: string | null; voidedAt: string | null; recordedByName: string | null }>;
  stages: Array<{ code: string; name: string; state: string; at: string | null }>;
  documents: Array<{ id: string; typeName: string; fileId: string | null; status: string; expiresOn: string | null }>;
  costs: Array<{ id: string; category: string; amountUsd: string; originalCurrency: string; originalAmount: string; incurredOn: string; paidFrom: string | null; entryNo: string; voidedAt: string | null; invoiceId: string | null }>;
  invoices: Array<{ id: string; invoiceNo: string; status: string; total: string }>;
  guaranteeCases: Array<{ id: string; reason: string; outcome: string; reportedOn: string }>;
}

export function PlacementDetail() {
  const { id } = useParams();
  const q = useQ<PDetail>(['placement', id], `/processing/${id}`);
  const { can } = useAuth();
  const nav = useNavigate();
  const [modal, setModal] = useState<'' | 'release' | 'cost' | 'guarantee' | 'record' | 'travel'>('');
  const [lmis, setLmis] = useState({ status: '', at: '', note: '' });
  const reload = () => q.refetch();
  const anim = useEnter(q.data?.id);
  const addLmis = useM(() => post(`/processing/${id}/lmis-status`, { status: lmis.status, occurredAt: new Date(lmis.at).toISOString(), note: lmis.note || null }), { ok: 'LMIS status recorded', onDone: () => (setLmis({ status: '', at: '', note: '' }), reload()) });
  const voidLmis = useM((eid: string) => post(`/lmis-status/${eid}/void`, { reason: 'Entered by mistake' }), { ok: 'LMIS status voided', onDone: reload });
  const stage = useM((v: { stageCode: string; outcome: string; occurredOn?: string }) => post(`/processing/${id}/stage`, v), { ok: 'Stage updated', onDone: reload });
  const release = useM((reason: string) => post(`/processing/${id}/release`, { reason }), { ok: 'Candidate released back to the pool', onDone: () => (setModal(''), reload()) });
  const close = useM(() => post(`/processing/${id}/close`), { ok: 'Placement closed', onDone: reload });
  const invoice = useM(() => post<{ id: string }>('/invoices', { placementId: id }), { ok: 'Draft invoice created', onDone: (r) => nav(`/staff/accounting/invoices/${r.id}`) });
  const voidCost = useM((cid: string) => post(`/costs/${cid}/void`, { reason: 'Entered by mistake' }), { ok: 'Cost voided with a reversal', onDone: reload });
  const verify = useM((v: { kind: 'visa' | 'agreement'; approve: boolean; reason?: string }) => post(`/processing/${id}/documents/${v.kind}/verify`, { approve: v.approve, reason: v.reason ?? null }), { ok: 'Saved', onDone: () => (setReject(null), reload()) });
  const [reject, setReject] = useState<null | 'visa' | 'agreement'>(null);
  // A visa or agreement the client sent by email or on paper, uploaded here by staff.
  const [visaNo, setVisaNo] = useState('');
  const sendDoc = useM((v: { kind: 'visa' | 'agreement'; fileId: string }) => post(`/processing/${id}/${v.kind}`, { fileId: v.fileId, visaNumber: v.kind === 'visa' ? visaNo || null : null }), {
    ok: 'Uploaded for the client',
    onDone: () => (setVisaNo(''), reload()),
  });
  const [costHist, setCostHist] = useState<null | { id: string; category: string }>(null);
  return (
    <Loading q={q}>
      {() => {
        const p = q.data!;
        const live = ['selected', 'visa_received', 'processing', 'departed', 'arrived'].includes(p.status);
        const active = p.lmisEvents.filter((e) => !e.voidedAt);
        const next = LMIS.filter((s) => !active.some((a) => a.status === s));
        const cur = p.stages.find((s) => s.state === 'current');
        return (
          <div ref={anim} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="crumb" data-a>
              <Link to="/staff/processing">LMIS board</Link> / {p.candidate.refNo}
            </div>
            <section className="hero phead" data-a>
              <h1>{p.candidate.fullName}</h1>
              <p>
                {p.candidate.refNo} · LMIS {p.candidate.lmisId ?? '–'} · Passport {p.candidate.passportNumber ?? '–'} · {p.organisation.shortName}
                {p.partner ? ` / ${p.partner.name}` : ''}
              </p>
              <div className="acts" style={{ marginTop: 14 }}>
                <span className="pill in">{label(p.status)}</span>
                <Link className="btn s sm" to={`/staff/candidates/${p.candidate.id}`}>Profile</Link>
                {can('invoices', 'create') && p.invoices.every((i) => i.status === 'void') && live && (
                  <Btn small busy={invoice.isPending} icon="doc" onClick={() => invoice.mutate(undefined)}>
                    Create invoice
                  </Btn>
                )}
                {can('lmis', 'approve') && ['selected', 'visa_received', 'processing'].includes(p.status) && (
                  <Btn small kind="d" onClick={() => setModal('release')}>
                    Release
                  </Btn>
                )}
                {p.status === 'arrived' && can('lmis', 'edit') && (
                  <Btn small kind="g" busy={close.isPending} onClick={() => close.mutate(undefined)}>
                    Close placement
                  </Btn>
                )}
                {['departed', 'arrived', 'closed'].includes(p.status) && (
                  <Btn small kind="w" onClick={() => setModal('guarantee')}>
                    Guarantee case
                  </Btn>
                )}
              </div>
            </section>
            {p.cancelReason && (
              <div className="card" data-a style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger)', color: 'var(--danger)' }}>
                <b>{label(p.status)}:</b> {p.cancelReason}
              </div>
            )}
            <div className="g2">
              <Card title="Processing stages">
                <div className="tl">
                  {p.stages.map((s) => (
                    <div key={s.code} className={`t ${s.state === 'done' ? 'dn' : s.state === 'skipped' ? 'sk' : s.state === 'current' ? 'cur' : ''}`}>
                      <span className="d">{s.state === 'done' && <Icon n="check" size="sm" />}</span>
                      <b style={{ fontWeight: s.state === 'current' ? 800 : 600 }}>{s.name}</b>
                      <span className="tm">{s.at ? date(s.at) : s.state === 'skipped' ? 'skipped' : ''}</span>
                    </div>
                  ))}
                </div>
                {cur && live && can('lmis', 'edit') && (
                  <div className="toolbar" style={{ marginTop: 12 }}>
                    <Btn small kind="g" icon="check" busy={stage.isPending} onClick={() => stage.mutate({ stageCode: cur.code, outcome: 'done', occurredOn: today() })}>
                      Mark “{cur.name}” done
                    </Btn>
                    {!['selected', 'departed', 'arrived'].includes(cur.code) && (
                      <Btn small onClick={() => stage.mutate({ stageCode: cur.code, outcome: 'skipped' })}>
                        Skip
                      </Btn>
                    )}
                  </div>
                )}
              </Card>
              <Card title="LMIS statuses" actions={<span className="mut">As shown on the LMIS portal</span>}>
                <div className="tl">
                  {p.lmisEvents.map((e) => (
                    <div key={e.id} className={`t ${e.voidedAt ? 'sk' : 'dn'}`}>
                      <span className="d">{!e.voidedAt && <Icon n="check" size="sm" />}</span>
                      <div>
                        <b style={{ textDecoration: e.voidedAt ? 'line-through' : undefined }}>{label(e.status)}</b>
                        <div className="mut" style={{ fontSize: 12 }}>{e.recordedByName}{e.note ? ` · ${e.note}` : ''}</div>
                      </div>
                      <span className="tm">{dateTime(e.occurredAt)}</span>
                    </div>
                  ))}
                  {p.lmisEvents.length === 0 && <p className="mut">Nothing recorded yet.</p>}
                </div>
                {live && can('lmis', 'edit') && next.length > 0 && (
                  <div className="fg" style={{ marginTop: 12 }}>
                    <Field label="Next status">
                      <Select value={lmis.status} onChange={(v) => setLmis({ ...lmis, status: v })} options={[{ value: next[0], label: label(next[0]) }]} placeholder="Choose" />
                    </Field>
                    <Field label="Date and time on LMIS">
                      <input type="datetime-local" value={lmis.at} onChange={(e) => setLmis({ ...lmis, at: e.target.value })} />
                    </Field>
                    <Field label="Note">
                      <input value={lmis.note} onChange={(e) => setLmis({ ...lmis, note: e.target.value })} />
                    </Field>
                    <div style={{ alignSelf: 'end' }}>
                      <Btn kind="v" busy={addLmis.isPending} disabled={!lmis.status || !lmis.at} onClick={() => addLmis.mutate(undefined)}>
                        Record
                      </Btn>
                    </div>
                  </div>
                )}
                {active.length > 0 && can('lmis', 'edit') && (
                  <Btn small kind="ghost" icon="x" onClick={() => voidLmis.mutate(active.sort((a, b) => LMIS.indexOf(b.status) - LMIS.indexOf(a.status))[0].id)}>
                    Void latest status
                  </Btn>
                )}
              </Card>
            </div>
            <Card title="Client documents" actions={<span className="mut">From the client, or uploaded here when they send it by email</span>}>
              <div className="docpair">
                {(['visa', 'agreement'] as const).map((k) => {
                  const d = p.clientDocs?.[k] ?? (k === 'visa' ? (p.visaFileId ? { fileId: p.visaFileId, status: 'pending', verifiedAt: null, note: null } : null) : p.agreementFileId ? { fileId: p.agreementFileId, status: 'pending', verifiedAt: null, note: null } : null);
                  return (
                    <DocPanel
                      key={k}
                      title={k === 'visa' ? 'Visa' : 'Signed agreement'}
                      doc={d}
                      canUpload={can('lmis', 'edit') && ['selected', 'visa_received', 'processing'].includes(p.status)}
                      busy={sendDoc.isPending}
                      onSubmit={(fileId) => sendDoc.mutateAsync({ kind: k, fileId })}
                      extra={k === 'visa' ? <Field label="Visa number (optional)"><input value={visaNo} onChange={(e) => setVisaNo(e.target.value)} /></Field> : undefined}
                      actions={
                        d && can('lmis', 'edit') && (
                          <>
                            {d.status !== 'valid' && <Btn small kind="g" icon="check" busy={verify.isPending} onClick={() => verify.mutate({ kind: k, approve: true })}>Verify</Btn>}
                            {d.status !== 'rejected' && <Btn small kind="d" icon="x" onClick={() => setReject(k)}>Reject</Btn>}
                          </>
                        )
                      }
                    />
                  );
                })}
              </div>
              {!p.visaFileId && !p.agreementFileId && <p className="mut" style={{ marginBottom: 0 }}>Waiting for the client to upload the visa and the signed agreement. If they sent them another way, upload them here.</p>}
            </Card>
            {reject && <ReasonModal title={`Reject the ${reject === 'visa' ? 'visa' : 'signed agreement'}`} label="What should the client fix?" action="Reject" busy={verify.isPending} onClose={() => setReject(null)} onSubmit={(r) => verify.mutate({ kind: reject, approve: false, reason: r })} />}
            {costHist && <ItemHistoryModal type="cost" id={costHist.id} title={`History of ${costHist.category}`} onClose={() => setCostHist(null)} />}
            <div className="g2">
              <Card title="Visa, agreement and travel" actions={can('lmis', 'edit') && <Btn small kind="s" icon="edit" onClick={() => setModal('travel')}>Travel</Btn>}>
                <div className="kv">
                  <span>Visa number</span>
                  <b>{p.visaNumber ?? '–'}</b>
                  <span>Expected travel</span>
                  <b>{date(p.expectedTravelDate)}</b>
                  <span>Travelled</span>
                  <b>{date(p.travelDate)}</b>
                  <span>Flight</span>
                  <b>{p.flightDetails ?? '–'}</b>
                  <span>Arrived</span>
                  <b>{p.arrivedAt ? `${date(p.arrivedAt)}${p.arrivalConfirmedBy ? ` (confirmed by ${p.arrivalConfirmedBy})` : ''}` : '–'}</b>
                  <span>Guarantee</span>
                  <b>{p.guaranteeEndsOn ? `until ${date(p.guaranteeEndsOn)}` : `${p.guaranteeMonths} months from arrival`}</b>
                </div>
              </Card>
              <Card title="LMIS record" actions={can('lmis', 'edit') && <Btn small kind="s" icon="edit" onClick={() => setModal('record')}>Edit</Btn>}>
                {p.lmisRecord ? (
                  <div className="kv">
                    <span>Employer</span>
                    <b>{p.lmisRecord.employerName ?? '–'}</b>
                    <span>City</span>
                    <b>{p.lmisRecord.employerCity ?? '–'}</b>
                    <span>Employer phone</span>
                    <b>{p.lmisRecord.employerPhone ?? '–'}</b>
                    <span>House number</span>
                    <b>{p.lmisRecord.houseNumber ?? '–'}</b>
                    <span>Contract</span>
                    <b>
                      {date(p.lmisRecord.contractStart)} to {date(p.lmisRecord.contractEnd)}
                    </b>
                    <span>Medical</span>
                    <b>{label(p.lmisRecord.medicalStatus)}</b>
                    <span>Ministry fee</span>
                    <b>{p.lmisRecord.ministryFeeAmount ? `${money(p.lmisRecord.ministryFeeAmount)} paid ${date(p.lmisRecord.ministryFeePaidOn)}` : '–'}</b>
                  </div>
                ) : (
                  <Empty icon="clip" title="No LMIS details yet" />
                )}
              </Card>
            </div>
            <Card title="Costs paid by Careall" actions={can('costs', 'create') && live && <Btn small kind="p" icon="plus" onClick={() => setModal('cost')}>Add cost</Btn>}>
              {p.costs.length === 0 ? (
                <Empty icon="money" title="No costs recorded" />
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Cost</th>
                        <th>Paid from</th>
                        <th>Voucher</th>
                        <th className="r">Original</th>
                        <th className="r">USD</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {p.costs.map((c) => (
                        <tr key={c.id} style={{ opacity: c.voidedAt ? 0.5 : 1 }}>
                          <td>{date(c.incurredOn)}</td>
                          <td>
                            {c.category} {c.voidedAt && <span className="pill bd">Void</span>} {c.invoiceId && <span className="pill ok">Billed</span>}
                          </td>
                          <td>{c.paidFrom ?? '–'}</td>
                          <td>{c.entryNo}</td>
                          <td className="r">{c.originalCurrency !== 'USD' ? money(c.originalAmount, c.originalCurrency) : ''}</td>
                          <td className="r">{amt(c.amountUsd)}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {!c.voidedAt && !c.invoiceId && can('costs', 'delete') && <Btn small kind="ghost" icon="x" onClick={() => voidCost.mutate(c.id)}>Void</Btn>}
                            {can('accounting', 'view') && <Btn small kind="ghost" icon="clock" aria-label={`History of ${c.category}`} onClick={() => setCostHist({ id: c.id, category: c.category })} />}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <div className="g2">
              <Card title="Documents">
                {p.documents.length === 0 ? <Empty icon="file" title="No documents" /> : p.documents.map((d) => (
                  <div key={d.id} className="line-it" style={{ alignItems: 'center' }}>
                    <span style={{ flex: 1 }}>{d.typeName}</span>
                    <Pill s={d.status} />
                    <FileButton id={d.fileId} />
                  </div>
                ))}
              </Card>
              <Card title="Invoices and guarantee">
                {p.invoices.map((i) => (
                  <Link key={i.id} to={`/staff/accounting/invoices/${i.id}`} className="line-it" style={{ color: 'inherit' }}>
                    <b style={{ flex: 1 }}>{i.invoiceNo}</b>
                    <Pill s={i.status} />
                    <span>{money(i.total)}</span>
                  </Link>
                ))}
                {p.guaranteeCases.map((g) => (
                  <div key={g.id} className="line-it">
                    <span style={{ flex: 1 }}>Guarantee: {g.reason}</span>
                    <Pill s={g.outcome} />
                  </div>
                ))}
                {p.invoices.length === 0 && p.guaranteeCases.length === 0 && <Empty icon="doc" title="No invoice yet" />}
              </Card>
            </div>
            {modal === 'release' && <ReasonModal title="Release candidate" action="Release" busy={release.isPending} onClose={() => setModal('')} onSubmit={(r) => release.mutate(r)}><p className="mut">The candidate becomes available to other clients again.</p></ReasonModal>}
            {modal === 'cost' && <CostModal candidateId={p.candidate.id} placementId={p.id} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'guarantee' && <GuaranteeModal placementId={p.id} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'record' && <RecordModal p={p} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
            {modal === 'travel' && <TravelModal p={p} onClose={() => setModal('')} onDone={() => (setModal(''), reload())} />}
          </div>
        );
      }}
    </Loading>
  );
}

function RecordModal({ p, onClose, onDone }: { p: PDetail; onClose: () => void; onDone: () => void }) {
  const r = p.lmisRecord ?? {};
  const [v, setV] = useState<Record<string, string>>({
    employerName: r.employerName ?? '', employerCity: r.employerCity ?? '', employerPhone: r.employerPhone ?? '', employerAltPhone: r.employerAltPhone ?? '', houseNumber: r.houseNumber ?? '', visaNumber: r.visaNumber ?? '', contractStart: r.contractStart ?? '', contractEnd: r.contractEnd ?? '', medicalStatus: r.medicalStatus ?? 'pending', ministryFeeAmount: r.ministryFeeAmount ?? '', ministryFeePaidOn: r.ministryFeePaidOn ?? '',
  });
  const body = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));
  const m = useM(() => put(`/processing/${p.id}/lmis-record`, { ...body, medicalStatus: v.medicalStatus }), { ok: 'LMIS record saved', onDone });
  const f = (k: string, l: string, type = 'text') => (
    <Field label={l}>
      <input type={type} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </Field>
  );
  return (
    <Modal wide title="LMIS record" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <p className="mut"><Icon n="lock" size="sm" /> Employer name, phones, house and visa number are stored encrypted.</p>
      <div className="fg">
        {f('employerName', 'Employer name')}
        {f('employerCity', 'City')}
        {f('employerPhone', 'Employer phone')}
        {f('employerAltPhone', 'Alternative phone')}
        {f('houseNumber', 'House number')}
        {f('visaNumber', 'Visa number')}
        {f('contractStart', 'Contract start', 'date')}
        {f('contractEnd', 'Contract end', 'date')}
        <Field label="Medical">
          <Select value={v.medicalStatus} onChange={(x) => setV({ ...v, medicalStatus: x })} options={[{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }]} />
        </Field>
        {f('ministryFeeAmount', 'Ministry fee (USD)')}
        {f('ministryFeePaidOn', 'Ministry fee paid on', 'date')}
      </div>
    </Modal>
  );
}

function TravelModal({ p, onClose, onDone }: { p: PDetail; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ expectedTravelDate: p.expectedTravelDate ?? '', flightDetails: p.flightDetails ?? '', arrivalConfirmedBy: p.arrivalConfirmedBy ?? '' });
  const m = useM(() => patch(`/processing/${p.id}/travel`, { expectedTravelDate: v.expectedTravelDate || null, flightDetails: v.flightDetails || null, arrivalConfirmedBy: v.arrivalConfirmedBy || null }), { ok: 'Travel saved', onDone });
  return (
    <Modal title="Travel" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Save</Btn>}>
      <div className="fg">
        <Field label="Expected travel date">
          <DateInput value={v.expectedTravelDate} onChange={(e) => setV({ ...v, expectedTravelDate: e.target.value })} />
        </Field>
        <Field label="Flight details" hint="Stored encrypted">
          <input value={v.flightDetails} onChange={(e) => setV({ ...v, flightDetails: e.target.value })} />
        </Field>
        <Field label="Arrival confirmed by">
          <input value={v.arrivalConfirmedBy} onChange={(e) => setV({ ...v, arrivalConfirmedBy: e.target.value })} />
        </Field>
      </div>
      <p className="mut">Mark the Departed and Arrived stages on the timeline. Arrival starts the guarantee period.</p>
    </Modal>
  );
}

export function CostModal({ candidateId, placementId, onClose, onDone }: { candidateId: string; placementId?: string; onClose: () => void; onDone: () => void }) {
  const ref = useQ<{ costCategories: Array<{ code: string; name: string; isReimbursable: boolean }> }>(['reference'], '/reference');
  const cb = useQ<Array<{ id: string; name: string; currency: string; cashBank: { kind: string } }>>(['cash-bank'], '/accounting/cash-bank');
  const [v, setV] = useState({ categoryCode: '', originalCurrency: 'USD', originalAmount: '', fxRate: '', incurredOn: today(), paidFromAccountId: '', paidTo: '', notes: '', receiptFileId: '' });
  const m = useM(
    () => post<{ entryNo: string; amountUsd: string }>('/costs', { candidateId, placementId: placementId ?? null, ...v, fxRate: v.fxRate || null, paidTo: v.paidTo || null, notes: v.notes || null, receiptFileId: v.receiptFileId || null }),
    { ok: (r) => `Cost recorded: USD ${r.amountUsd} (${r.entryNo})`, onDone },
  );
  return (
    <Modal title="Add a cost" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} disabled={!v.categoryCode || !v.originalAmount || !v.paidFromAccountId} onClick={() => m.mutate(undefined)}>Save and post</Btn>}>
      <div className="fg">
        <Field label="Cost type">
          <Select value={v.categoryCode} onChange={(x) => setV({ ...v, categoryCode: x })} options={(ref.data?.costCategories ?? []).map((c) => ({ value: c.code, label: `${c.name}${c.isReimbursable ? '' : ' (not billed)'}` }))} placeholder="Choose" />
        </Field>
        <Field label="Paid from">
          <Select value={v.paidFromAccountId} onChange={(x) => setV({ ...v, paidFromAccountId: x, originalCurrency: cb.data?.find((a) => a.id === x)?.currency ?? v.originalCurrency })} options={(cb.data ?? []).map((a) => ({ value: a.id, label: `${a.name} (${a.cashBank.kind})` }))} placeholder="Cash or bank" />
        </Field>
        <Field label="Currency">
          <Select value={v.originalCurrency} onChange={(x) => setV({ ...v, originalCurrency: x })} options={['USD', 'ETB', 'AED', 'KWD'].map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="Amount">
          <input inputMode="decimal" value={v.originalAmount} onChange={(e) => setV({ ...v, originalAmount: e.target.value })} />
        </Field>
        {v.originalCurrency !== 'USD' && (
          <Field label={`Rate (${v.originalCurrency} per USD)`} hint="Leave empty to use the rate in Settings">
            <input inputMode="decimal" value={v.fxRate} onChange={(e) => setV({ ...v, fxRate: e.target.value })} />
          </Field>
        )}
        <Field label="Date">
          <DateInput value={v.incurredOn} onChange={(e) => setV({ ...v, incurredOn: e.target.value })} />
        </Field>
        <Field label="Paid to">
          <input value={v.paidTo} onChange={(e) => setV({ ...v, paidTo: e.target.value })} />
        </Field>
        <Field label="Notes">
          <input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
      </div>
      <FileDrop kind="receipt" accept="image/*,application/pdf" label="Receipt" previewId={v.receiptFileId || null} onUploaded={(id) => setV((x) => ({ ...x, receiptFileId: id }))} />
      <p className="mut">This posts a cash or bank payment voucher automatically.</p>
    </Modal>
  );
}

function GuaranteeModal({ placementId, onClose, onDone }: { placementId: string; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ reportedOn: today(), reason: '' });
  const m = useM(() => post(`/processing/${placementId}/guarantee`, v), { ok: 'Guarantee case opened', onDone });
  return (
    <Modal title="Open a guarantee case" onClose={onClose} footer={<Btn kind="w" busy={m.isPending} disabled={!v.reason} onClick={() => m.mutate(undefined)}>Open case</Btn>}>
      <Field label="Reported on">
        <DateInput value={v.reportedOn} onChange={(e) => setV({ ...v, reportedOn: e.target.value })} />
      </Field>
      <Field label="What happened">
        <textarea value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
      </Field>
    </Modal>
  );
}

export function Costs() {
  const { q, pager } = usePagedQ<{ id: string; candidateId: string; candidateRef: string; candidateName: string; category: string; amountUsd: string; originalCurrency: string; originalAmount: string; incurredOn: string; paidFrom: string | null; entryNo: string; voidedAt: string | null; invoiceId: string | null }, { activeTotal: string }>(['costs'], '/costs');
  const ref = useEnter(q.data?.total);
  const total = q.data?.activeTotal ?? '0';
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Candidate costs" sub={`Everything Careall paid for candidates. Active total ${money(total)}.`} />
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.total === 0 ? <Empty icon="money" title="No costs yet">Add costs from a placement on the LMIS board.</Empty> : (
              <PageOf rows={q.data!.items} pager={pager}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead>
                        <tr><th>Date</th><th>Candidate</th><th>Cost</th><th>Paid from</th><th>Voucher</th><th className="r">Original</th><th className="r">USD</th></tr>
                      </thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.id} style={{ opacity: c.voidedAt ? 0.5 : 1 }}>
                            <td>{date(c.incurredOn)}</td>
                            <td><Link to={`/staff/candidates/${c.candidateId}`}>{c.candidateName}</Link> <span className="mut">{c.candidateRef}</span></td>
                            <td>{c.category} {c.voidedAt && <span className="pill bd">Void</span>} {c.invoiceId && <span className="pill ok">Billed</span>}</td>
                            <td>{c.paidFrom ?? 'Vendor bill'}</td>
                            <td>{c.entryNo}</td>
                            <td className="r">{c.originalCurrency !== 'USD' ? money(c.originalAmount, c.originalCurrency) : ''}</td>
                            <td className="r">{amt(c.amountUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PageOf>
            )
          }
        </Loading>
      </Card>
    </div>
  );
}

export function Guarantee() {
  const q = useQ<Array<{ id: string; placementId: string; organisation: string; candidateRef: string; candidateName: string; reportedOn: string; reason: string; outcome: string; guaranteeEndsOn: string | null; refundAmount: string | null }>>(['guarantee'], '/guarantee-cases');
  const [open, setOpen] = useState<string | null>(null);
  const ref = useEnter(q.data);
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Guarantee cases" sub="When a worker leaves or the sponsor is unhappy inside the guarantee period. Refunds go to the refund ledger." />
      <Card flat>
        <Loading q={q}>
          {() =>
            q.data!.length === 0 ? <Empty icon="shield" title="No guarantee cases" /> : (
              <Paged items={q.data!} size={25}>
                {(rows) => (
                  <div className="tw">
                    <table>
                      <thead><tr><th>Reported</th><th>Candidate</th><th>Client</th><th>Reason</th><th>Guarantee ends</th><th>Outcome</th><th /></tr></thead>
                      <tbody>
                        {rows.map((g) => (
                          <tr key={g.id}>
                            <td>{date(g.reportedOn)}</td>
                            <td><Link to={`/staff/processing/${g.placementId}`}>{g.candidateName}</Link></td>
                            <td>{g.organisation}</td>
                            <td>{g.reason}</td>
                            <td>{date(g.guaranteeEndsOn)}</td>
                            <td><Pill s={g.outcome} />{g.refundAmount ? ` ${money(g.refundAmount)}` : ''}</td>
                            <td>{g.outcome === 'pending' && <Btn small kind="s" onClick={() => setOpen(g.id)}>Resolve</Btn>}</td>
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
      {open && <Resolve id={open} onClose={() => setOpen(null)} onDone={() => (setOpen(null), q.refetch())} />}
    </div>
  );
}

function Resolve({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const cb = useQ<Array<{ id: string; name: string }>>(['cash-bank'], '/accounting/cash-bank');
  const [v, setV] = useState({ outcome: 'replacement', resolvedOn: today(), refundAmount: '', refundFromAccountId: '', notes: '' });
  const m = useM(() => post(`/guarantee-cases/${id}/resolve`, { ...v, refundAmount: v.outcome === 'refund' ? v.refundAmount : null, refundFromAccountId: v.outcome === 'refund' ? v.refundFromAccountId : null, notes: v.notes || null }), { ok: 'Case resolved', onDone });
  return (
    <Modal title="Resolve guarantee case" onClose={onClose} footer={<Btn kind="p" busy={m.isPending} onClick={() => m.mutate(undefined)}>Resolve</Btn>}>
      <div className="fg">
        <Field label="Outcome">
          <Select value={v.outcome} onChange={(x) => setV({ ...v, outcome: x })} options={[{ value: 'replacement', label: 'Replacement' }, { value: 'refund', label: 'Refund' }, { value: 'none', label: 'No action' }]} />
        </Field>
        <Field label="Resolved on">
          <DateInput value={v.resolvedOn} onChange={(e) => setV({ ...v, resolvedOn: e.target.value })} />
        </Field>
        {v.outcome === 'refund' && (
          <>
            <Field label="Refund amount (USD)">
              <input inputMode="decimal" value={v.refundAmount} onChange={(e) => setV({ ...v, refundAmount: e.target.value })} />
            </Field>
            <Field label="Paid from">
              <Select value={v.refundFromAccountId} onChange={(x) => setV({ ...v, refundFromAccountId: x })} options={(cb.data ?? []).map((a) => ({ value: a.id, label: a.name }))} placeholder="Cash or bank" />
            </Field>
          </>
        )}
        <Field label="Notes" span>
          <input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
