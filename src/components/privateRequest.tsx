import { post } from '../lib/api';
import { date, dateTime } from '../lib/format';
import { FileButton, FileDrop } from './files';
import { Modal, Pill, useM } from './ui';

/** A private request as the API returns it, to staff and to the client who sent it. */
export type PrivateRequest = {
  id: string;
  organisation?: string;
  candidateName: string;
  candidatePhone: string | null;
  passportNumber: string | null;
  sponsorName: string;
  sponsorPhone: string | null;
  notes: string | null;
  status: string;
  createdAt: string;
  decidedAt: string | null;
  candidateId: string | null;
  placementId: string | null;
  passportFileId: string | null;
  visaFileId: string | null;
  agreementFileId: string | null;
  /** Older requests have an uploaded Labour ID; new ones only the typed number. */
  labourIdFileId: string | null;
  labourIdNumber: string | null;
};

export const REQUEST_DOCS = [
  { key: 'passportFileId', label: 'Passport copy', required: true },
  { key: 'visaFileId', label: 'Visa', required: false },
  { key: 'agreementFileId', label: 'Agreement', required: false },
] as const;

export type RequestDocKey = (typeof REQUEST_DOCS)[number]['key'];

/**
 * Everything in a private request, before any profile exists: the person, the sponsor and the documents.
 * The client who sent it can add documents until the request is linked to a profile.
 */
export function PrivateRequestDetail({ r, onClose, clientCanEdit, onChanged, footer }: { r: PrivateRequest; onClose: () => void; clientCanEdit?: boolean; onChanged?: () => void; footer?: React.ReactNode }) {
  const editable = Boolean(clientCanEdit) && r.status !== 'declined' && !r.placementId;
  const add = useM((v: Partial<Record<RequestDocKey, string>>) => post(`/portal/private-requests/${r.id}/files`, v), { ok: 'Document added', invalidate: [['portal-private']], onDone: () => onChanged?.() });
  const rows: Array<[string, React.ReactNode]> = [
    ['Candidate', <b key="n">{r.candidateName}</b>],
    ["Candidate's phone", r.candidatePhone ?? '–'],
    ['Passport number', r.passportNumber ?? '–'],
    ['Sponsor', r.sponsorName],
    ["Sponsor's phone", r.sponsorPhone ?? '–'],
    [
      'Labour ID',
      <span key="l" style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {r.labourIdNumber ?? (r.labourIdFileId ? '' : '–')}
        {r.labourIdFileId && <FileButton id={r.labourIdFileId}>Open copy</FileButton>}
      </span>,
    ],
    ...(r.organisation ? ([['Client', r.organisation]] as Array<[string, React.ReactNode]>) : []),
    ['Sent', dateTime(r.createdAt)],
    ['Status', <Pill key="s" s={r.status} />],
    ...(r.decidedAt ? ([['Decided', date(r.decidedAt)]] as Array<[string, React.ReactNode]>) : []),
  ];
  return (
    <Modal title="Private request" onClose={onClose} footer={footer}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, auto) 1fr', gap: '8px 16px', fontSize: 14 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <span className="mut">{k}</span>
            <span>{v}</span>
          </div>
        ))}
      </div>
      {r.notes && (
        <div style={{ marginTop: 12 }}>
          <div className="mut" style={{ fontSize: 12 }}>Notes</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{r.notes}</div>
        </div>
      )}
      <h4 style={{ margin: '16px 0 8px' }}>Documents</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {REQUEST_DOCS.map((d) => {
          const id = r[d.key];
          return (
            <div key={d.key} className="line-it" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}>
                {d.label} {d.required && <span className="mut" style={{ fontSize: 12 }}>(required)</span>}
              </div>
              {id ? <FileButton id={id}>Open</FileButton> : editable ? null : <span className="mut">Not uploaded</span>}
              {editable && (
                <div style={{ width: 220, maxWidth: '100%' }}>
                  <FileDrop kind="document" accept="image/*,application/pdf" label={id ? 'Replace' : 'Upload'} onUploaded={(fid) => add.mutate({ [d.key]: fid })} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
