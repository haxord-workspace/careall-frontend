import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { initials, label } from '../lib/format';
import { LogoImg, SecureImg } from './files';

/** Layouts a client can pick. The order here is the order of the gallery. */
export const CV_LAYOUTS = [
  { id: 'form', name: 'Application form', hint: 'The standard Gulf agency form with tables and tick boxes' },
  { id: 'classic', name: 'Executive', hint: 'Centred letterhead, two clean columns' },
  { id: 'compact', name: 'Sidebar', hint: 'Coloured side panel with photo and key facts' },
  { id: 'modern', name: 'Modern', hint: 'Bold colour header and section cards' },
  { id: 'photo', name: 'Photo profile', hint: 'Large photo banner, fact cards' },
  { id: 'minimal', name: 'Minimal', hint: 'Plain, typographic, prints lightly' },
  { id: 'elegant', name: 'Elegant', hint: 'Serif name, centred letterhead, round portrait' },
  { id: 'timeline', name: 'Timeline', hint: 'Fact column and an experience timeline' },
  { id: 'banner', name: 'Bold banner', hint: 'Diagonal colour band, big name, stat tiles' },
  { id: 'cards', name: 'Soft cards', hint: 'Tinted page with rounded white cards' },
] as const;
export type CvLayout = (typeof CV_LAYOUTS)[number]['id'];

/** Template colours. All are dark enough for white text on headers and table heads. */
export const CV_COLOURS = [
  { hex: '#1E3A8A', name: 'Navy' },
  { hex: '#1D4ED8', name: 'Royal blue' },
  { hex: '#0369A1', name: 'Ocean' },
  { hex: '#0E7490', name: 'Cyan' },
  { hex: '#0F766E', name: 'Teal' },
  { hex: '#047857', name: 'Emerald' },
  { hex: '#166534', name: 'Forest' },
  { hex: '#4D7C0F', name: 'Olive' },
  { hex: '#A16207', name: 'Gold' },
  { hex: '#B45309', name: 'Amber' },
  { hex: '#C2410C', name: 'Burnt orange' },
  { hex: '#9A3412', name: 'Copper' },
  { hex: '#B91C1C', name: 'Red' },
  { hex: '#7F1D1D', name: 'Maroon' },
  { hex: '#BE123C', name: 'Rose' },
  { hex: '#9D174D', name: 'Berry' },
  { hex: '#86198F', name: 'Plum' },
  { hex: '#7E22CE', name: 'Purple' },
  { hex: '#4338CA', name: 'Indigo' },
  { hex: '#334155', name: 'Slate' },
  { hex: '#57534E', name: 'Stone' },
  { hex: '#0F172A', name: 'Charcoal' },
] as const;

export interface CvOptions {
  position: string;
  phone: string;
  email: string;
  website: string;
  font: 'inter' | 'serif' | 'rounded';
  showFullPhoto: boolean;
  showSkillGrid: boolean;
  /** "1200 AED", "120 KD". Empty leaves the line off. */
  salary: string;
  contractPeriod: string;
  /** Arabic labels next to the English ones, as on the Gulf agency forms. */
  arabic: boolean;
  /** Adds the passport scan as page 2 when it can be shown. */
  passportCopy: boolean;
}
export const DEFAULT_OPTIONS: CvOptions = { position: 'Domestic worker', phone: '', email: '', website: '', font: 'inter', showFullPhoto: true, showSkillGrid: true, salary: '', contractPeriod: '2 years', arabic: false, passportCopy: true };

export interface CvTemplate {
  layout: CvLayout;
  primaryColor: string;
  displayName: string;
  contactLine: string | null;
  footerText: string | null;
  logoUrl: string | null;
  /** The logo's file, used to load it through the signed-in route if the public address fails. */
  logoFileId?: string | null;
  /** Leave the logo off completely (no initials either). */
  noLogo?: boolean;
  options?: Partial<CvOptions> | null;
}

export interface CvCandidate {
  refNo: string;
  fullName: string;
  age: number;
  gender?: string;
  nationality?: string;
  religion: string | null;
  maritalStatus: string | null;
  childrenCount: number;
  heightCm: number | null;
  weightKg: number | null;
  education: string | null;
  skills: string[];
  languages: Array<{ language: string; level: string }>;
  experience: Array<{ country: string; position: string; years: number }>;
  media: Record<string, string>;
  passport?: { number: string | null; issueDate?: string; expiryDate: string; placeOfIssue?: string; scanFileId?: string | null } | null;
  /** Shown instead of the passport rows when there is no passport to show. */
  passportNote?: string;
  dateOfBirth?: string;
  placeOfBirth?: string | null;
  motherName?: string | null;
  phone?: string | null;
  remarks?: string | null;
  /** YYYY-MM-DD; the day the profile was registered. */
  applicationDate?: string;
}

/** Arabic labels for the bilingual form. Keys are the English labels used below. */
const AR: Record<string, string> = {
  'Full name': 'الاسم الكامل',
  Nationality: 'الجنسية',
  Religion: 'الديانة',
  'Date of birth': 'تاريخ الميلاد',
  'Place of birth': 'مكان الميلاد',
  "Mother's name": 'اسم الأم',
  Age: 'العمر',
  'Marital status': 'الحالة الاجتماعية',
  Children: 'عدد الأطفال',
  Height: 'الطول',
  Weight: 'الوزن',
  Education: 'المستوى التعليمي',
  Phone: 'رقم الهاتف',
  Passport: 'جواز السفر',
  'Passport no.': 'رقم الجواز',
  'Date of issue': 'تاريخ الإصدار',
  'Date of expiry': 'تاريخ الانتهاء',
  'Place of issue': 'مكان الإصدار',
  'Application date': 'تاريخ تقديم الطلب',
  'Ref. no.': 'الرقم المرجعي',
  'Position applied for': 'الوظيفة',
  'Monthly salary': 'الراتب الشهري',
  'Contract period': 'مدة العقد',
  'Personal details': 'البيانات الشخصية',
  'Passport details': 'بيانات جواز السفر',
  Application: 'بيانات الطلب',
  Languages: 'اللغات',
  Language: 'اللغة',
  Skills: 'المهارات',
  'Skills and duties': 'المهارات',
  'Experience abroad': 'الخبرات السابقة',
  'Previous employment abroad': 'الخبرات السابقة',
  Remarks: 'ملاحظات',
  Profile: 'نبذة',
  'Key facts': 'البيانات',
  'Passport copy': 'صورة جواز السفر',
};
const ArabicCtx = createContext(false);
/** A label, with its Arabic beside it when the template asks for Arabic. */
function Lbl({ k }: { k: string }) {
  const ar = useContext(ArabicCtx);
  return ar && AR[k] ? (
    <span className="cv-bi">
      <span>{k}</span>
      <span className="cv-ar" lang="ar" dir="rtl">{AR[k]}</span>
    </span>
  ) : (
    <>{k}</>
  );
}

const FONTS: Record<CvOptions['font'], string> = {
  inter: "Inter, 'Segoe UI', system-ui, sans-serif",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'Nunito', 'Segoe UI', system-ui, sans-serif",
};
const LEVELS = ['little', 'fair', 'good', 'fluent'];
const LEVEL_NAMES = ['Basic', 'Fair', 'Good', 'Fluent'];
const lvl = (l: string) => LEVELS.indexOf(l);
const dmy = (d?: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const yearsAbroad = (c: CvCandidate) => c.experience.reduce((a, b) => a + Number(b.years), 0);

/** The remarks staff wrote, or a short, factual profile sentence built from the candidate's own data. */
function summary(c: CvCandidate, position: string): string {
  if (c.remarks?.trim()) return c.remarks.trim();
  const y = yearsAbroad(c);
  const where = [...new Set(c.experience.map((x) => x.country))].join(', ');
  const skills = c.skills.slice(0, 4).join(', ').toLowerCase();
  return `${c.age}-year-old ${label(c.maritalStatus).toLowerCase()} ${c.religion ? `${label(c.religion).toLowerCase()} ` : ''}${c.gender ?? 'female'} candidate from ${c.nationality ?? 'Ethiopia'} applying as ${position.toLowerCase()}. ${y ? `${y} years of experience abroad (${where}).` : 'First time working abroad.'}${skills ? ` Skilled in ${skills}.` : ''}`;
}

function facts(c: CvCandidate): Array<[string, ReactNode]> {
  return [
    ['Full name', c.fullName],
    ['Nationality', c.nationality ?? 'Ethiopia'],
    ['Religion', label(c.religion)],
    ['Date of birth', c.dateOfBirth ? dmy(c.dateOfBirth) : '–'],
    ['Age', `${c.age} years`],
    ['Place of birth', c.placeOfBirth ?? '–'],
    ["Mother's name", c.motherName || '–'],
    ['Marital status', label(c.maritalStatus)],
    ['Children', String(c.childrenCount)],
    ['Height', c.heightCm ? `${c.heightCm} cm` : '–'],
    ['Weight', c.weightKg ? `${c.weightKg} kg` : '–'],
    ['Education', label(c.education)],
    ...(c.phone ? ([['Phone', c.phone]] as Array<[string, ReactNode]>) : []),
  ];
}

/** The application block at the top of the agency forms. */
function jobRows(c: CvCandidate, o: CvOptions): Array<[string, ReactNode]> {
  const rows: Array<[string, ReactNode]> = [
    ['Application date', dmy(c.applicationDate) || dmy(new Date().toISOString())],
    ['Ref. no.', c.refNo],
    ['Position applied for', o.position],
  ];
  if (o.salary.trim()) rows.push(['Monthly salary', o.salary]);
  if (o.contractPeriod.trim()) rows.push(['Contract period', o.contractPeriod]);
  return rows;
}

function passportRows(c: CvCandidate): Array<[string, ReactNode]> {
  if (!c.passport?.number) return [['Passport', <i key="p" className="cvm">{c.passportNote ?? 'Shown after selection'}</i>]];
  return [
    ['Passport no.', c.passport.number],
    ['Date of issue', dmy(c.passport.issueDate)],
    ['Date of expiry', dmy(c.passport.expiryDate)],
    ['Place of issue', c.passport.placeOfIssue ?? '–'],
  ];
}

// ---------- building blocks ----------

function Logo({ t, size = 56 }: { t: CvTemplate; size?: number }) {
  if (t.noLogo) return null;
  return (
    <span className="cv-logo" style={{ width: size, height: size }}>
      {t.logoUrl || t.logoFileId ? <LogoImg src={t.logoUrl} fileId={t.logoFileId} fallback={initials(t.displayName)} /> : initials(t.displayName)}
    </span>
  );
}
function Photo({ c, kind = 'photo', className = 'cv-photo' }: { c: CvCandidate; kind?: string; className?: string }) {
  return (
    <div className={className}>
      <SecureImg id={c.media[kind]} alt={kind === 'photo' ? c.fullName : `${c.fullName}, full length`} fallback={<span>{kind === 'photo' ? initials(c.fullName) : 'Full photo'}</span>} />
    </div>
  );
}
function Contacts({ t, o }: { t: CvTemplate; o: CvOptions }) {
  const items = [t.contactLine, o.phone, o.email, o.website].filter(Boolean);
  return items.length ? <div className="cv-contacts">{items.join('  ·  ')}</div> : null;
}
function KvTable({ title, rows }: { title?: string; rows: Array<[string, ReactNode]> }) {
  return (
    <table className="cv-t">
      {title && (
        <thead>
          <tr>
            <th colSpan={2}>
              <Lbl k={title} />
            </th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td className="k">
              <Lbl k={k} />
            </td>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function LanguageTable({ c, title = 'Languages' }: { c: CvCandidate; title?: string }) {
  return (
    <table className="cv-t cv-grid">
      <thead>
        <tr>
          <th className="l">
            <Lbl k={title} />
          </th>
          {LEVEL_NAMES.map((n) => (
            <th key={n}>{n}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {c.languages.map((l) => (
          <tr key={l.language}>
            <td className="k">{l.language}</td>
            {LEVELS.map((x, i) => (
              <td key={x} className="c">
                {lvl(l.level) === i ? '✓' : ''}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function SkillGrid({ c, all, title = 'Skills' }: { c: CvCandidate; all: string[]; title?: string }) {
  const names = [...new Set([...all, ...c.skills])];
  const has = new Set(c.skills.map((s) => s.toLowerCase()));
  const half = Math.ceil(names.length / 2);
  const cols = [names.slice(0, half), names.slice(half)];
  return (
    <table className="cv-t cv-grid">
      <thead>
        <tr>
          <th className="l">{title}</th>
          <th>Yes</th>
          <th>No</th>
          <th className="l">{title}</th>
          <th>Yes</th>
          <th>No</th>
        </tr>
      </thead>
      <tbody>
        {cols[0].map((n, i) => (
          <tr key={n}>
            {[n, cols[1][i]].map((s, j) => (s ? <SkillCells key={j} s={s} yes={has.has(s.toLowerCase())} /> : <td key={j} colSpan={3} />))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function SkillCells({ s, yes }: { s: string; yes: boolean }) {
  return (
    <>
      <td className="k">{s}</td>
      <td className="c">{yes ? '✓' : ''}</td>
      <td className="c">{yes ? '' : '✗'}</td>
    </>
  );
}
function Chips({ items }: { items: string[] }) {
  return <div className="cv-chips">{items.length ? items.map((s) => <span key={s}>{s}</span>) : <i className="cvm">–</i>}</div>;
}
function ExperienceTable({ c }: { c: CvCandidate }) {
  return (
    <table className="cv-t cv-grid">
      <thead>
        <tr>
          <th className="l">Country</th>
          <th className="l">Position</th>
          <th>Years</th>
        </tr>
      </thead>
      <tbody>
        {c.experience.length ? (
          c.experience.map((x, i) => (
            <tr key={i}>
              <td className="k">{x.country}</td>
              <td>{x.position}</td>
              <td className="c">{x.years}</td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={3} className="c cvm">
              First time abroad
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
function LangBars({ c }: { c: CvCandidate }) {
  return (
    <div className="cv-bars">
      {c.languages.map((l) => (
        <div key={l.language}>
          <span>{l.language}</span>
          <i>
            {LEVELS.map((x, i) => (
              <b key={x} className={i <= lvl(l.level) ? 'on' : ''} />
            ))}
          </i>
        </div>
      ))}
    </div>
  );
}
function H({ children }: { children: ReactNode }) {
  return <h3 className="cv-h">{typeof children === 'string' ? <Lbl k={children} /> : children}</h3>;
}
function Remarks({ c }: { c: CvCandidate }) {
  if (!c.remarks?.trim()) return null;
  return (
    <>
      <H>Remarks</H>
      <p className="cv-sum">{c.remarks.trim()}</p>
    </>
  );
}
function Footer({ t, o }: { t: CvTemplate; o: CvOptions }) {
  return (
    <div className="cv-foot">
      {t.footerText && <div>{t.footerText}</div>}
      <div className="cvm">
        {t.displayName}
        {o.phone ? ` · ${o.phone}` : ''}
        {o.email ? ` · ${o.email}` : ''}
      </div>
    </div>
  );
}

// ---------- layouts ----------

interface Props {
  t: CvTemplate;
  c: CvCandidate;
  o: CvOptions;
  all: string[];
}

function FormLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvf-head">
        <Logo t={t} size={64} />
        <div className="cvf-org">
          <h1>{t.displayName}</h1>
          <Contacts t={t} o={o} />
        </div>
        <div className="cvf-ref">
          <b>APPLICATION FOR EMPLOYMENT</b>
          <span>Ref. no. {c.refNo}</span>
        </div>
      </header>
      <div className="cvf-body">
        <div className="cvf-main">
          <KvTable title="Application" rows={jobRows(c, o)} />
          <KvTable title="Personal details" rows={facts(c)} />
          <KvTable title="Passport details" rows={passportRows(c)} />
          <LanguageTable c={c} />
        </div>
        <div className="cvf-side">
          <Photo c={c} />
          {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cv-full" />}
        </div>
      </div>
      {o.showSkillGrid ? (
        <SkillGrid c={c} all={all} title="Skills and duties" />
      ) : (
        <>
          <H>Skills</H>
          <Chips items={c.skills} />
        </>
      )}
      <div className="cv-sec-t">
        <Lbl k="Previous employment abroad" />
      </div>
      <ExperienceTable c={c} />
      <Remarks c={c} />
      <Footer t={t} o={o} />
    </>
  );
}

function ClassicLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvc-head">
        <Logo t={t} size={60} />
        <h1>{t.displayName}</h1>
        <Contacts t={t} o={o} />
      </header>
      <div className="cvc-name">
        <div>
          <h2>{c.fullName}</h2>
          <div className="cv-pos">
            {o.position} · Ref. {c.refNo}
          </div>
          <p className="cv-sum">{summary(c, o.position)}</p>
        </div>
        <Photo c={c} />
      </div>
      <div className="cv-2col">
        <div>
          <H>Personal details</H>
          <KvTable rows={facts(c).slice(1)} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
        </div>
        <div>
          <H>Application</H>
          <KvTable rows={[jobRows(c, o)[0], ...jobRows(c, o).slice(3)]} />
          <H>Languages</H>
          <LanguageTable c={c} title="Language" />
          <H>Experience abroad</H>
          <ExperienceTable c={c} />
          {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cv-full sm" />}
        </div>
      </div>
      <H>Skills</H>
      {o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />}
      <Footer t={t} o={o} />
    </>
  );
}

function SidebarLayout({ t, c, o, all }: Props) {
  return (
    <div className="cvs">
      <aside className="cvs-side">
        <Logo t={t} size={48} />
        <Photo c={c} />
        <h2>{c.fullName}</h2>
        <div className="cvs-pos">{o.position}</div>
        <div className="cvs-ref">Ref. {c.refNo}</div>
        <div className="cvs-block">
          <h4>
            <Lbl k="Key facts" />
          </h4>
          {[...jobRows(c, o).slice(3), ...facts(c).slice(1)].map(([k, v]) => (
            <div key={k} className="cvs-kv">
              <span>
                <Lbl k={k} />
              </span>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="cvs-block">
          <h4>Languages</h4>
          <LangBars c={c} />
        </div>
      </aside>
      <main className="cvs-main">
        <div className="cvs-org">
          <b>{t.displayName}</b>
          <Contacts t={t} o={o} />
        </div>
        <H>Profile</H>
        <p className="cv-sum">{summary(c, o.position)}</p>
        <H>Skills</H>
        {o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />}
        <H>Experience abroad</H>
        <ExperienceTable c={c} />
        <H>Passport details</H>
        <KvTable rows={passportRows(c)} />
        <div className="cvm">
          <Lbl k="Application date" />: {jobRows(c, o)[0][1]}
        </div>
        {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cv-full sm" />}
        <Footer t={t} o={o} />
      </main>
    </div>
  );
}

function ModernLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvm-head">
        <div className="cvm-org">
          <Logo t={t} size={52} />
          <div>
            <b>{t.displayName}</b>
            <Contacts t={t} o={o} />
          </div>
        </div>
        <div className="cvm-person">
          <Photo c={c} />
          <div>
            <h2>{c.fullName}</h2>
            <div className="cvm-pos">{o.position}</div>
            <div className="cvm-tags">
              <span>{c.age} yrs</span>
              <span>{label(c.religion)}</span>
              <span>{label(c.maritalStatus)}</span>
              <span>Ref. {c.refNo}</span>
            </div>
          </div>
        </div>
      </header>
      <div className="cvm-body">
        <section className="cvm-card wide">
          <H>Profile</H>
          <p className="cv-sum">{summary(c, o.position)}</p>
        </section>
        <section className="cvm-card">
          <H>Personal details</H>
          <div className="cv-withfull">
            <KvTable rows={facts(c).slice(1)} />
            {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cv-full sm" />}
          </div>
        </section>
        <section className="cvm-card">
          <H>Application</H>
          <KvTable rows={[jobRows(c, o)[0], ...jobRows(c, o).slice(3)]} />
          <H>Languages</H>
          <LangBars c={c} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
        </section>
        <section className="cvm-card wide">
          <H>Skills</H>
          {o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />}
        </section>
        <section className="cvm-card wide">
          <H>Experience abroad</H>
          <ExperienceTable c={c} />
        </section>
      </div>
      <Footer t={t} o={o} />
    </>
  );
}

function PhotoLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvp-hero">
        <Photo c={c} />
        <div className="cvp-who">
          <div className="cvp-org">
            <Logo t={t} size={40} />
            <span>{t.displayName}</span>
          </div>
          <h2>{c.fullName}</h2>
          <div>
            {o.position} · Ref. {c.refNo}
          </div>
        </div>
        {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cvp-full" />}
      </header>
      <div className="cvp-cards">
        {[jobRows(c, o)[0], ...jobRows(c, o).slice(3), ...facts(c).slice(1)].map(([k, v]) => (
          <div key={k}>
            <span>
              <Lbl k={k} />
            </span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <p className="cv-sum">{summary(c, o.position)}</p>
      <div className="cv-2col">
        <div>
          <H>Languages</H>
          <LanguageTable c={c} title="Language" />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
        </div>
        <div>
          <H>Experience abroad</H>
          <ExperienceTable c={c} />
        </div>
      </div>
      <H>Skills</H>
      {o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />}
      <Footer t={t} o={o} />
    </>
  );
}

function MinimalLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvn-head">
        <div>
          <h2>{c.fullName}</h2>
          <div className="cv-pos">
            {o.position} · Ref. {c.refNo}
          </div>
        </div>
        <Logo t={t} size={44} />
      </header>
      <div className="cvn-top">
        <Photo c={c} />
        <p className="cv-sum">{summary(c, o.position)}</p>
        {o.showFullPhoto && c.media.full_photo && <Photo c={c} kind="full_photo" className="cv-full sm" />}
      </div>
      <div className="cv-2col">
        <div>
          <H>Personal details</H>
          <KvTable rows={facts(c).slice(1)} />
        </div>
        <div>
          <H>Application</H>
          <KvTable rows={[jobRows(c, o)[0], ...jobRows(c, o).slice(3)]} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
          <H>Languages</H>
          <LanguageTable c={c} title="Language" />
        </div>
      </div>
      <H>Experience abroad</H>
      <ExperienceTable c={c} />
      <H>Skills</H>
      {o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />}
      <div className="cvn-foot">
        <b>{t.displayName}</b>
        <Contacts t={t} o={o} />
        {t.footerText && <div className="cvm">{t.footerText}</div>}
      </div>
    </>
  );
}

const Skills = ({ c, o, all }: { c: CvCandidate; o: CvOptions; all: string[] }) => (o.showSkillGrid ? <SkillGrid c={c} all={all} /> : <Chips items={c.skills} />);
const FullPhoto = ({ c, o, className = 'cv-full sm' }: { c: CvCandidate; o: CvOptions; className?: string }) =>
  o.showFullPhoto && c.media.full_photo ? <Photo c={c} kind="full_photo" className={className} /> : null;
const appRows = (c: CvCandidate, o: CvOptions) => [jobRows(c, o)[0], ...jobRows(c, o).slice(3)];

/** Elegant: serif name, centred letterhead, round portrait, fine rules. */
function ElegantLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cve-head">
        <Logo t={t} size={46} />
        <div className="cve-org">{t.displayName}</div>
        <Contacts t={t} o={o} />
      </header>
      <div className="cve-hero">
        <Photo c={c} />
        <div className="cve-who">
          <span className="cve-kicker">{o.position}</span>
          <h2>{c.fullName}</h2>
          <div className="cve-meta">
            Ref. {c.refNo} · {c.age} years · {c.nationality ?? 'Ethiopia'}
          </div>
          <p className="cv-sum">{summary(c, o.position)}</p>
        </div>
        <FullPhoto c={c} o={o} />
      </div>
      <div className="cv-2col">
        <div>
          <H>Personal details</H>
          <KvTable rows={facts(c).slice(1)} />
        </div>
        <div>
          <H>Application</H>
          <KvTable rows={appRows(c, o)} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
          <H>Languages</H>
          <LangBars c={c} />
        </div>
      </div>
      <H>Experience abroad</H>
      <ExperienceTable c={c} />
      <H>Skills</H>
      <Skills c={c} o={o} all={all} />
      <Footer t={t} o={o} />
    </>
  );
}

/** Timeline: tinted fact column on the left, experience as a timeline on the right. */
function TimelineLayout({ t, c, o, all }: Props) {
  return (
    <>
      <header className="cvt-head">
        <div className="cvt-who">
          <div className="cvt-org">
            <Logo t={t} size={34} />
            <span>{t.displayName}</span>
          </div>
          <h2>{c.fullName}</h2>
          <div className="cv-pos">
            {o.position} · Ref. {c.refNo}
          </div>
          <Contacts t={t} o={o} />
        </div>
        <Photo c={c} />
      </header>
      <div className="cvt-body">
        <div className="cvt-side">
          <h4>
            <Lbl k="Personal details" />
          </h4>
          {facts(c)
            .slice(1)
            .map(([k, v]) => (
              <div key={k} className="cvt-kv">
                <span>
                  <Lbl k={k} />
                </span>
                <b>{v}</b>
              </div>
            ))}
          <h4>
            <Lbl k="Languages" />
          </h4>
          <LangBars c={c} />
          <FullPhoto c={c} o={o} />
        </div>
        <div className="cvt-main">
          <H>Profile</H>
          <p className="cv-sum">{summary(c, o.position)}</p>
          <H>Experience abroad</H>
          <ol className="cvt-line">
            {c.experience.length ? (
              c.experience.map((x, i) => (
                <li key={i}>
                  <b>{x.position}</b>
                  <span>
                    {x.country} · {x.years} {Number(x.years) === 1 ? 'year' : 'years'}
                  </span>
                </li>
              ))
            ) : (
              <li>
                <b>First time abroad</b>
                <span>No previous employment abroad</span>
              </li>
            )}
          </ol>
          <H>Application</H>
          <KvTable rows={appRows(c, o)} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
          <H>Skills</H>
          <Skills c={c} o={o} all={all} />
        </div>
      </div>
      <Footer t={t} o={o} />
    </>
  );
}

/** Bold banner: diagonal colour band, big name, round photo on the edge, stat tiles. */
function BannerLayout({ t, c, o, all }: Props) {
  const stats: Array<[string, ReactNode]> = [
    ['Age', c.age],
    ['Height', c.heightCm ? `${c.heightCm} cm` : '–'],
    ['Weight', c.weightKg ? `${c.weightKg} kg` : '–'],
    ['Children', c.childrenCount],
  ];
  return (
    <>
      <header className="cvb-band">
        <div className="cvb-org">
          <Logo t={t} size={40} />
          <div>
            <b>{t.displayName}</b>
            <Contacts t={t} o={o} />
          </div>
        </div>
        <div className="cvb-name">
          <span>{o.position}</span>
          <h2>{c.fullName}</h2>
          <em>Ref. {c.refNo}</em>
        </div>
        <Photo c={c} />
      </header>
      <div className="cvb-stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <b>{v}</b>
            <span>
              <Lbl k={k} />
            </span>
          </div>
        ))}
      </div>
      <div className="cvb-body">
        <p className="cv-sum">{summary(c, o.position)}</p>
        <div className="cv-2col">
          <div>
            <H>Personal details</H>
            <KvTable rows={facts(c).slice(1)} />
          </div>
          <div>
            <H>Application</H>
            <KvTable rows={appRows(c, o)} />
            <H>Passport details</H>
            <KvTable rows={passportRows(c)} />
            <div className="cv-withfull">
              <div>
                <H>Languages</H>
                <LangBars c={c} />
              </div>
              <FullPhoto c={c} o={o} />
            </div>
          </div>
        </div>
        <H>Experience abroad</H>
        <ExperienceTable c={c} />
        <H>Skills</H>
        <Skills c={c} o={o} all={all} />
      </div>
      <Footer t={t} o={o} />
    </>
  );
}

/** Soft cards: tinted page, rounded white cards, pill tags. */
function CardsLayout({ t, c, o, all }: Props) {
  const tags = [`${c.age} yrs`, c.nationality ?? 'Ethiopia', c.religion ? label(c.religion) : '', c.maritalStatus ? label(c.maritalStatus) : ''].filter(Boolean);
  return (
    <>
      <header className="cvk-head">
        <Logo t={t} size={44} />
        <div>
          <b>{t.displayName}</b>
          <Contacts t={t} o={o} />
        </div>
        <span className="cvk-ref">Ref. {c.refNo}</span>
      </header>
      <section className="cvk-card cvk-hero">
        <Photo c={c} />
        <div className="cvk-who">
          <h2>{c.fullName}</h2>
          <div className="cv-pos">{o.position}</div>
          <div className="cvk-pills">
            {tags.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          <p className="cv-sum">{summary(c, o.position)}</p>
        </div>
        <FullPhoto c={c} o={o} />
      </section>
      <div className="cvk-grid">
        <section className="cvk-card">
          <H>Personal details</H>
          <KvTable rows={facts(c).slice(1)} />
        </section>
        <section className="cvk-card">
          <H>Application</H>
          <KvTable rows={appRows(c, o)} />
          <H>Passport details</H>
          <KvTable rows={passportRows(c)} />
          <H>Languages</H>
          <LangBars c={c} />
        </section>
        <section className="cvk-card wide">
          <H>Experience abroad</H>
          <ExperienceTable c={c} />
        </section>
        <section className="cvk-card wide">
          <H>Skills</H>
          <Skills c={c} o={o} all={all} />
        </section>
      </div>
      <Footer t={t} o={o} />
    </>
  );
}

const RENDER: Record<CvLayout, (p: Props) => ReactNode> = {
  form: FormLayout,
  classic: ClassicLayout,
  compact: SidebarLayout,
  modern: ModernLayout,
  photo: PhotoLayout,
  minimal: MinimalLayout,
  elegant: ElegantLayout,
  timeline: TimelineLayout,
  banner: BannerLayout,
  cards: CardsLayout,
};

/** The A4 page itself (794 × 1123 px at 96 dpi). Prints as one A4 sheet. */
export function CvPage({ t, c, allSkills = [] }: { t: CvTemplate; c: CvCandidate; allSkills?: string[] }) {
  const o: CvOptions = { ...DEFAULT_OPTIONS, ...(t.options ?? {}) };
  const layout = (RENDER[t.layout] ? t.layout : 'form') as CvLayout;
  const Render = RENDER[layout];
  const style = { '--c': t.primaryColor, '--cf': FONTS[o.font] ?? FONTS.inter } as CSSProperties;
  const scan = o.passportCopy ? c.passport?.scanFileId : null;
  const page = useRef<HTMLDivElement>(null);
  // Printing ("Download CV" or Ctrl+P): the PDF is named after the candidate,
  // and page 1 is shrunk to fit one A4 sheet so nothing spills onto a blank page.
  useEffect(() => {
    let title = '';
    const before = () => {
      const el = page.current;
      // Layout thumbnails (sample candidate) sit in .noprint: they must not rename the PDF.
      if (!el || el.closest('.noprint, .thumb')) return;
      title = document.title;
      document.title = c.fullName.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'CV';
      // Measure the content, not the on-screen sheet (which has a 1123 px minimum).
      el.style.removeProperty('zoom');
      el.style.minHeight = '0';
      const h = el.offsetHeight;
      el.style.minHeight = '';
      const A4 = 1090; // 297 mm is 1122 px at 96 dpi; keep a margin for print rounding
      if (h > A4) el.style.setProperty('zoom', String(A4 / h));
    };
    const after = () => {
      if (title) document.title = title;
      title = '';
      page.current?.style.removeProperty('zoom');
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [c.fullName]);
  return (
    <ArabicCtx.Provider value={o.arabic}>
      <div ref={page} className={`cv4 cv4-${layout}${o.arabic ? ' cv4-ar' : ''}`} style={style}>
        <Render t={t} c={c} o={o} all={allSkills} />
      </div>
      {scan && (
        // Page 2: the passport copy, as the agency CVs attach it.
        <div className="cv4 cv4-pp" style={style}>
          <h3 className="cv-h">
            <Lbl k="Passport copy" /> · {c.fullName} · {c.refNo}
          </h3>
          <div className="cv-pp">
            <SecureImg id={scan} alt={`Passport of ${c.fullName}`} fallback={<span className="cvm">The passport copy could not be loaded.</span>} />
          </div>
        </div>
      )}
    </ArabicCtx.Provider>
  );
}

/** Shows the A4 page scaled down to fit its container (phone, panel or thumbnail). Prints at full size. */
export function CvView({ t, c, allSkills, maxScale = 1 }: { t: CvTemplate; c: CvCandidate; allSkills?: string[]; maxScale?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, h: 1123 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const scale = Math.min(maxScale, el.clientWidth / 794);
      setFit({ scale, h: (page.current?.offsetHeight ?? 1123) * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (page.current) ro.observe(page.current);
    return () => ro.disconnect();
  }, [maxScale]);
  return (
    <div ref={box} className="cv-fit" style={{ height: fit.h }}>
      <div ref={page} className="cv-scale" style={{ transform: `scale(${fit.scale})` }}>
        <CvPage t={t} c={c} allSkills={allSkills} />
      </div>
    </div>
  );
}

export const SAMPLE_CV: CvCandidate = {
  refNo: 'CARE/0000/2026',
  fullName: 'Sample Candidate',
  age: 27,
  gender: 'female',
  nationality: 'Ethiopia',
  religion: 'muslim',
  maritalStatus: 'single',
  childrenCount: 0,
  heightCm: 160,
  weightKg: 56,
  education: 'secondary',
  skills: ['Cleaning', 'Cooking', 'Child care', 'Ironing'],
  languages: [
    { language: 'Amharic', level: 'fluent' },
    { language: 'Arabic', level: 'fair' },
    { language: 'English', level: 'little' },
  ],
  experience: [{ country: 'United Arab Emirates', position: 'Housemaid', years: 2 }],
  media: {},
  // Dummy values so template previews show the passport block filled in.
  passport: { number: 'EP0000000', issueDate: '2024-01-15', expiryDate: '2029-01-14', placeOfIssue: 'Addis Ababa' },
  dateOfBirth: '1999-03-01',
  placeOfBirth: 'Addis Ababa',
};
