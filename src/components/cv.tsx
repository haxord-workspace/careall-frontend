import { initials, label } from '../lib/format';
import { SecureImg } from './files';

export interface CvTemplate {
  layout: 'classic' | 'compact' | 'photo';
  primaryColor: string;
  displayName: string;
  contactLine: string | null;
  footerText: string | null;
  logoUrl: string | null;
}

export interface CvCandidate {
  refNo: string;
  fullName: string;
  age: number;
  gender?: string;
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
  passport?: { number: string | null; expiryDate: string } | null;
  dateOfBirth?: string;
}

function Logo({ t }: { t: CvTemplate }) {
  return <span className="cvlogo">{t.logoUrl ? <img src={t.logoUrl} alt="" /> : initials(t.displayName)}</span>;
}

function Facts({ c }: { c: CvCandidate }) {
  return (
    <div className="kv">
      <span>Reference</span>
      <b>{c.refNo}</b>
      <span>Age</span>
      <b>{c.age}</b>
      <span>Religion</span>
      <b>{label(c.religion)}</b>
      <span>Marital status</span>
      <b>{label(c.maritalStatus)}</b>
      <span>Children</span>
      <b>{c.childrenCount}</b>
      <span>Height / weight</span>
      <b>
        {c.heightCm ?? '–'} cm / {c.weightKg ?? '–'} kg
      </b>
      <span>Education</span>
      <b>{label(c.education)}</b>
      {c.passport?.number && (
        <>
          <span>Passport</span>
          <b>{c.passport.number}</b>
        </>
      )}
    </div>
  );
}

function Body({ c }: { c: CvCandidate }) {
  const years = c.experience.reduce((a, b) => a + Number(b.years), 0);
  return (
    <>
      <h4>Skills</h4>
      <div>{c.skills.length ? c.skills.map((s) => <span key={s} className="tg">{s}</span>) : <span className="mut">–</span>}</div>
      <h4>Languages</h4>
      <div>{c.languages.map((l) => <span key={l.language} className="tg">{l.language}: {label(l.level)}</span>)}</div>
      <h4>Experience abroad {years ? `(${years} years)` : ''}</h4>
      <div>{c.experience.length ? c.experience.map((x, i) => <span key={i} className="tg">{x.country} · {x.position} · {x.years} y</span>) : <span className="mut">First time abroad</span>}</div>
    </>
  );
}

/** The candidate CV, in the client's own template (logo, colour, layout). Printable. */
export function CvView({ t, c }: { t: CvTemplate; c: CvCandidate }) {
  const photo = (
    <span className="cvp">
      <SecureImg id={c.media.photo} alt={c.fullName} fallback={initials(c.fullName)} />
    </span>
  );
  const style = { '--c': t.primaryColor } as React.CSSProperties;
  const footer = (
    <div className="ft">
      {t.footerText ?? ''} {t.contactLine ? `· ${t.contactLine}` : ''}
    </div>
  );
  if (t.layout === 'compact') {
    return (
      <div className="cv compact" style={style}>
        <div className="sd">
          <Logo t={t} />
          {photo}
          <b style={{ fontSize: 16 }}>{c.fullName}</b>
          <span style={{ opacity: 0.85 }}>{c.refNo}</span>
        </div>
        <div className="ct">
          <div className="cvh" style={{ marginBottom: 12 }}>
            <h2>{t.displayName}</h2>
          </div>
          <Facts c={c} />
          <Body c={c} />
          {footer}
        </div>
      </div>
    );
  }
  if (t.layout === 'photo') {
    return (
      <div className="cv photo" style={style}>
        <div className="hero2">
          {photo}
          <div style={{ flex: 1 }}>
            <h2>{c.fullName}</h2>
            <div>{c.refNo} · {c.age} years</div>
          </div>
          <Logo t={t} />
        </div>
        <div className="g2">
          <div><Facts c={c} /></div>
          <div><Body c={c} /></div>
        </div>
        {footer}
      </div>
    );
  }
  return (
    <div className="cv" style={style}>
      <div className="cvh">
        <div>
          <h2>{t.displayName}</h2>
          {t.contactLine && <div className="mut">{t.contactLine}</div>}
        </div>
        <Logo t={t} />
      </div>
      <div className="cvb">
        {photo}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ marginBottom: 10 }}>{c.fullName}</h2>
          <Facts c={c} />
        </div>
      </div>
      <Body c={c} />
      {footer}
    </div>
  );
}

export const SAMPLE_CV: CvCandidate = {
  refNo: 'CA-0000',
  fullName: 'Sample Candidate',
  age: 27,
  religion: 'muslim',
  maritalStatus: 'single',
  childrenCount: 0,
  heightCm: 160,
  weightKg: 56,
  education: 'secondary',
  skills: ['Cleaning', 'Cooking', 'Child care'],
  languages: [{ language: 'Amharic', level: 'fluent' }, { language: 'Arabic', level: 'fair' }],
  experience: [{ country: 'United Arab Emirates', position: 'Housemaid', years: 2 }],
  media: {},
};
