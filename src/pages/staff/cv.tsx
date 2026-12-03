import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CV_COLOURS, CV_LAYOUTS, CvView, DEFAULT_OPTIONS, SAMPLE_CV, type CvCandidate, type CvLayout, type CvOptions, type CvTemplate } from '../../components/cv';
import { CvDownload } from '../../components/cvDownload';
import { Btn, Card, Empty, Field, Loading, Modal, PageHead, useQ } from '../../components/ui';
import { date } from '../../lib/format';

interface Branding {
  name: string;
  address: string;
  phone?: string;
  email?: string;
  website?: string;
  logoUrl: string | null;
}

/** Careall's own colours for the plain CV. */
const COLOURS = CV_COLOURS.map((x) => x.hex as string);

/** A CV in Careall's name only: never a client's letterhead or logo. */
function careallTemplate(b: Branding | undefined, s: { layout: CvLayout; color: string; logo: boolean; options: CvOptions }): CvTemplate {
  return {
    layout: s.layout,
    primaryColor: s.color,
    displayName: b?.name || 'Careall Foreign Employment Agency',
    contactLine: b?.address || null,
    footerText: null,
    // Without an uploaded company logo, the app icon stands in as the Careall mark.
    logoUrl: b?.logoUrl ?? '/icon-512.png',
    noLogo: !s.logo,
    // Letterhead contacts come from Settings → Company and tax.
    options: { ...s.options, phone: b?.phone ?? '', email: b?.email ?? '', website: b?.website ?? '' },
  };
}

const useBranding = () => useQ<Branding>(['branding'], '/public/branding');
const useSkillNames = () => (useQ<Array<{ name: string }>>(['skills'], '/skills').data ?? []).map((s) => s.name);

/** What the staff candidate endpoint returns, as far as the CV needs it. */
interface StaffCandidate extends Omit<CvCandidate, 'skills' | 'nationality' | 'applicationDate'> {
  id: string;
  nationalityId: string | null;
  skills: Array<{ name: string }>;
  createdAt: string;
}

export function CandidateCv() {
  const { id } = useParams();
  const q = useQ<StaffCandidate>(['candidate', id], `/candidates/${id}`);
  const countries = useQ<Array<{ id: string; name: string }>>(['countries'], '/countries');
  const brand = useBranding();
  const allSkills = useSkillNames();
  const [layout, setLayout] = useState<CvLayout>('form');
  const [color, setColor] = useState(COLOURS[0]);
  const [logo, setLogo] = useState(true);
  const [options, setOptions] = useState<CvOptions>(DEFAULT_OPTIONS);
  const setO = (p: Partial<CvOptions>) => setOptions((o) => ({ ...o, ...p }));
  const t = careallTemplate(brand.data, { layout, color, logo, options });
  return (
    <Loading q={q}>
      {() => {
        const d = q.data!;
        const c: CvCandidate = {
          ...d,
          skills: d.skills.map((s) => s.name),
          nationality: countries.data?.find((x) => x.id === d.nationalityId)?.name ?? 'Ethiopia',
          applicationDate: d.createdAt.slice(0, 10),
          passportNote: 'Not on file yet',
        };
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="crumb noprint">
              <Link to="/staff/candidates">Candidates</Link> / <Link to={`/staff/candidates/${d.id}`}>{d.refNo}</Link> / CV
            </div>
            <div className="noprint">
              <PageHead title={`CV · ${d.fullName}`} sub="A plain Careall CV. No client letterhead or logo is used.">
                <Link className="btn s" to="/staff/cv-templates">CV templates</Link>
                <CvDownload kind="p" c={c} value={{ passportCopy: options.passportCopy, showFullPhoto: options.showFullPhoto }} onChange={setO} />
              </PageHead>
            </div>
            <div className="g21 cv-staff">
              <div>
                <CvView t={t} c={c} allSkills={allSkills} />
              </div>
              <div className="noprint" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <Card title="Logo">
                  <div className="toolbar" role="radiogroup" aria-label="Logo">
                    <button type="button" role="radio" aria-checked={logo} className={`chip ${logo ? 'on' : ''}`} onClick={() => setLogo(true)}>Careall logo</button>
                    <button type="button" role="radio" aria-checked={!logo} className={`chip ${!logo ? 'on' : ''}`} onClick={() => setLogo(false)}>No logo</button>
                  </div>
                  {logo && !brand.data?.logoUrl && <p className="mut" style={{ fontSize: 12.5, marginTop: 8 }}>Using the app icon. Upload the company logo in Settings → Company and tax to use it here.</p>}
                </Card>
                <Card title="Layout">
                  <div className="tpl-gal">
                    {CV_LAYOUTS.map((l) => (
                      <button key={l.id} type="button" className={`tpl ${layout === l.id ? 'on' : ''}`} aria-pressed={layout === l.id} onClick={() => setLayout(l.id)}>
                        <div className="thumb">
                          <CvView t={{ ...t, layout: l.id }} c={SAMPLE_CV} allSkills={allSkills} />
                        </div>
                        <b>{l.name}</b>
                      </button>
                    ))}
                  </div>
                </Card>
                <Card title="Details">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <Field label="Colour">
                      <div className="toolbar">
                        {CV_COLOURS.map(({ hex: x, name }) => (
                          <button key={x} type="button" aria-label={name} title={name} aria-pressed={color === x} onClick={() => setColor(x)} style={{ width: 32, height: 32, borderRadius: 999, background: x, border: color === x ? '3px solid #fff' : 0, boxShadow: color === x ? `0 0 0 2px ${x}` : 'none', cursor: 'pointer' }} />
                        ))}
                        <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} aria-label="Custom colour" title="Custom colour" />
                      </div>
                    </Field>
                    <Field label="Position applied for">
                      <input value={options.position} onChange={(e) => setO({ position: e.target.value })} />
                    </Field>
                    <div className="fg">
                      <Field label="Monthly salary">
                        <input value={options.salary} placeholder="e.g. 1200 AED" onChange={(e) => setO({ salary: e.target.value })} />
                      </Field>
                      <Field label="Contract period">
                        <input value={options.contractPeriod} placeholder="e.g. 2 years" onChange={(e) => setO({ contractPeriod: e.target.value })} />
                      </Field>
                    </div>
                    <label className="toolbar" style={{ gap: 8, cursor: 'pointer' }}>
                      <input type="checkbox" checked={options.arabic} onChange={(e) => setO({ arabic: e.target.checked })} /> Arabic labels
                    </label>
                    <label className="toolbar" style={{ gap: 8, cursor: 'pointer' }}>
                      <input type="checkbox" checked={options.passportCopy} onChange={(e) => setO({ passportCopy: e.target.checked })} /> Add the passport copy as page 2
                    </label>
                    {options.passportCopy && !d.passport?.scanFileId && <p className="mut" style={{ fontSize: 12.5 }}>No passport scan is uploaded for this candidate yet.</p>}
                    <label className="toolbar" style={{ gap: 8, cursor: 'pointer' }}>
                      <input type="checkbox" checked={options.showFullPhoto} onChange={(e) => setO({ showFullPhoto: e.target.checked })} /> Show the full-length photo
                    </label>
                    <label className="toolbar" style={{ gap: 8, cursor: 'pointer' }}>
                      <input type="checkbox" checked={options.showSkillGrid} onChange={(e) => setO({ showSkillGrid: e.target.checked })} /> Skills as a yes / no table
                    </label>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

interface TemplateRow extends CvTemplate {
  id: string;
  name: string;
  organisation: string | null;
  updatedAt: string;
}

const layoutName = (id: string) => CV_LAYOUTS.find((l) => l.id === id)?.name ?? id;

export function CvTemplates() {
  const q = useQ<TemplateRow[]>(['cv-templates'], '/cv-templates');
  const brand = useBranding();
  const allSkills = useSkillNames();
  const [open, setOpen] = useState<{ title: string; t: CvTemplate } | null>(null);
  const careall = (layout: CvLayout) => careallTemplate(brand.data, { layout, color: COLOURS[0], logo: true, options: DEFAULT_OPTIONS });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="CV templates" sub="The standard layouts, and the template each client uses in their portal. Click one to see it full size." />
      <Card title="Standard layouts" actions={<span className="mut">Shown in Careall's name with a sample candidate</span>}>
        <div className="tpl-gal">
          {CV_LAYOUTS.map((l) => (
            <button key={l.id} type="button" className="tpl" onClick={() => setOpen({ title: l.name, t: careall(l.id) })}>
              <div className="thumb">
                <CvView t={careall(l.id)} c={SAMPLE_CV} allSkills={allSkills} />
              </div>
              <b>{l.name}</b>
              <small>{l.hint}</small>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Client templates">
        <Loading q={q}>
          {() =>
            !q.data!.length ? (
              <Empty icon="image" title="No templates yet" />
            ) : (
              <div className="tpl-gal">
                {q.data!.map((r) => {
                  const title = r.organisation ?? 'Default (clients without their own)';
                  return (
                    <button key={r.id} type="button" className="tpl" onClick={() => setOpen({ title: `${title} · ${layoutName(r.layout)}`, t: r })}>
                      <div className="thumb">
                        <CvView t={r} c={SAMPLE_CV} allSkills={allSkills} />
                      </div>
                      <b>{title}</b>
                      <small>
                        {layoutName(r.layout)} · updated {date(r.updatedAt)}
                      </small>
                    </button>
                  );
                })}
              </div>
            )
          }
        </Loading>
      </Card>
      {open && (
        <Modal wide title={open.title} onClose={() => setOpen(null)}>
          <CvView t={open.t} c={SAMPLE_CV} allSkills={allSkills} />
        </Modal>
      )}
    </div>
  );
}
