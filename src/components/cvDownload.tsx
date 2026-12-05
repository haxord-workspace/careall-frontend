import { useState } from 'react';
import type { CvCandidate } from './cv';
import { Btn, Modal } from './ui';

export interface CvDownloadChoice {
  passportCopy: boolean;
  showFullPhoto: boolean;
}

/**
 * "Download CV": asks whether the passport copy and the full-length photo go in,
 * then opens the print dialog (save as PDF). The preview behind the dialog follows
 * the ticks, so an image switched on has time to load before printing.
 */
export function CvDownload({ c, value, onChange, kind = '', label = 'Download CV' }: { c: CvCandidate; value: CvDownloadChoice; onChange: (v: CvDownloadChoice) => void; kind?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const hasScan = Boolean(c.passport?.scanFileId);
  const hasFull = Boolean(c.media.full_photo);
  const go = () => {
    setOpen(false);
    window.setTimeout(() => window.print(), 400);
  };
  return (
    <>
      <Btn type="button" kind={kind} icon="print" onClick={() => setOpen(true)}>
        {label}
      </Btn>
      {open && (
        <Modal
          title="Download CV"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Btn type="button" onClick={() => setOpen(false)}>Cancel</Btn>
              <Btn type="button" kind="p" icon="download" onClick={go}>Download PDF</Btn>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="mut" style={{ margin: 0 }}>Choose what goes into the PDF for {c.fullName}.</p>
            <label className="toolbar" style={{ gap: 10, cursor: hasScan ? 'pointer' : 'not-allowed', opacity: hasScan ? 1 : 0.55 }}>
              <input type="checkbox" disabled={!hasScan} checked={hasScan && value.passportCopy} onChange={(e) => onChange({ ...value, passportCopy: e.target.checked })} />
              <span>
                <b style={{ display: 'block' }}>Passport copy</b>
                <span className="mut" style={{ fontSize: 12.5 }}>{hasScan ? 'Added as page 2' : 'No passport scan is available for this candidate'}</span>
              </span>
            </label>
            <label className="toolbar" style={{ gap: 10, cursor: hasFull ? 'pointer' : 'not-allowed', opacity: hasFull ? 1 : 0.55 }}>
              <input type="checkbox" disabled={!hasFull} checked={hasFull && value.showFullPhoto} onChange={(e) => onChange({ ...value, showFullPhoto: e.target.checked })} />
              <span>
                <b style={{ display: 'block' }}>Full-length photo</b>
                <span className="mut" style={{ fontSize: 12.5 }}>{hasFull ? 'Shown beside the details, head to feet' : 'No full-length photo is uploaded'}</span>
              </span>
            </label>
            <p className="mut" style={{ margin: 0, fontSize: 12.5 }}>In the print dialog choose “Save as PDF”. The file is named after the candidate.</p>
          </div>
        </Modal>
      )}
    </>
  );
}
