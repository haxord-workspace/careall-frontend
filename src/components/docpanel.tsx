import { useState, type ReactNode } from 'react';
import { dateTime } from '../lib/format';
import { FileButton, FileDrop, FilePreview } from './files';
import { Icon } from './icons';
import { Btn } from './ui';

export interface ClientDoc { fileId: string; status: string; verifiedAt: string | null; note: string | null }

export function DocStatus({ d }: { d: ClientDoc | null }) {
  if (!d) return <span className="pill mu">Not uploaded</span>;
  if (d.status === 'valid') return <span className="pill ok">Verified{d.verifiedAt ? ` ${dateTime(d.verifiedAt)}` : ''}</span>;
  if (d.status === 'rejected') return <span className="pill bd">Rejected</span>;
  return <span className="pill wa">Awaiting verification</span>;
}

/**
 * One document box (visa or signed agreement). Both boxes sit in a `.docpair` grid so they always have the
 * same width and height. Uploading shows a preview first; the file is only submitted after "Submit".
 */
export function DocPanel({
  title,
  doc,
  canUpload,
  extra,
  busy,
  onSubmit,
  actions,
}: {
  title: string;
  doc: ClientDoc | null;
  canUpload: boolean;
  extra?: ReactNode;
  busy?: boolean;
  onSubmit?: (fileId: string) => Promise<unknown>;
  actions?: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? doc?.fileId ?? null;
  const replaceable = canUpload && doc?.status !== 'valid';
  return (
    <div className="docbox">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ flex: 1, fontSize: 15 }}>{title}</b>
        {draft ? <span className="pill in">Preview, not submitted</span> : <DocStatus d={doc} />}
      </div>
      <div className="docbody">
        <div className="docprev">{shown ? <FilePreview id={shown} alt={title} /> : <Icon n="file" size="lg" />}</div>
        {!draft && doc?.status === 'rejected' && doc.note && <div className="lock-note warn" style={{ margin: 0 }}><span>Rejected: {doc.note}</span></div>}
        {draft ? (
          <>
            {extra}
            <p className="mut" style={{ margin: 0, fontSize: 13 }}>Check that this is the right file and that it is readable, then submit it.</p>
            <div className="toolbar">
              <Btn kind="p" icon="check" busy={busy} onClick={() => onSubmit?.(draft).then(() => setDraft(null))}>Submit {title.toLowerCase()}</Btn>
              <Btn onClick={() => setDraft(null)}>Cancel</Btn>
              <FileButton id={draft}>Open</FileButton>
            </div>
          </>
        ) : (
          <>
            {replaceable && (
              <FileDrop kind="document" accept="image/*,application/pdf" label={doc ? `Replace ${title.toLowerCase()}` : `Upload ${title.toLowerCase()}`} hint="PDF or photo. You can check it before submitting." onUploaded={(id) => setDraft(id)} />
            )}
            <div className="toolbar">
              {doc && <FileButton id={doc.fileId}>Open full size</FileButton>}
              {actions}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
