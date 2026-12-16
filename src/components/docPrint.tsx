import type { ReactNode } from 'react';
import { LogoImg } from './files';
import { useQ } from './ui';

type Branding = { name: string; address: string | null; phone: string; email: string; website: string; logoUrl: string | null };

/**
 * Letterhead for printed accounting documents (day book, statements, vouchers). Only visible on paper / PDF:
 * logo and company details on the left, the document title and its period or number on the right.
 * Wrap the page in `.doc-print` so the standard print styles (A4, page numbers, plain tables) apply.
 */
export function DocHead({ title, lines, party }: { title: string; lines?: ReactNode[]; party?: ReactNode }) {
  const b = useQ<Branding>(['branding'], '/public/branding');
  const c = b.data;
  const contact = c ? [c.phone, c.email, c.website].filter(Boolean).join(' · ') : '';
  return (
    <div className="print-only doc-head">
      <div className="doc-co">
        {c?.logoUrl && <LogoImg src={c.logoUrl} alt="" style={{ height: 46, width: 'auto' }} />}
        <div>
          <div className="doc-co-name">{c?.name ?? ''}</div>
          {c?.address && <div className="doc-co-line">{c.address}</div>}
          {contact && <div className="doc-co-line">{contact}</div>}
        </div>
      </div>
      <div className="doc-title">
        <div className="doc-title-name">{title}</div>
        {(lines ?? []).filter(Boolean).map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      {party && <div className="doc-party">{party}</div>}
    </div>
  );
}

/** Closing block of a printed document: print date and, for vouchers, signature lines. */
export function DocFoot({ signatures }: { signatures?: string[] }) {
  const now = new Date();
  const stamp = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return (
    <div className="print-only doc-foot">
      {signatures && signatures.length > 0 && (
        <div className="doc-signs">
          {signatures.map((s) => (
            <div key={s}>{s}</div>
          ))}
        </div>
      )}
      <div className="doc-stamp">Printed on {stamp}. This is a computer-generated document.</div>
    </div>
  );
}
