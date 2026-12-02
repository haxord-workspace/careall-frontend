import { useState } from 'react';
import { Icon } from './icons';
import { Btn, Modal, useToast } from './ui';

/**
 * A common share button. It needs no API connection: it uses the device share sheet when the browser has one,
 * plus WhatsApp and email links and copy to clipboard. Only a text summary is shared, never personal files.
 */
export function ShareButton({ title, text, small = true }: { title: string; text: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn small={small} icon="share" onClick={() => setOpen(true)} className="noprint">Share</Btn>
      {open && <ShareModal title={title} text={text} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareModal({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const toast = useToast();
  const [body, setBody] = useState(text);
  const native = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const go = (url: string) => {
    window.open(url, '_blank', 'noopener');
    onClose();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast('Copied');
      onClose();
    } catch {
      toast('Could not copy', 'err');
    }
  };
  const sheet = async () => {
    try {
      await navigator.share({ title, text: body });
      onClose();
    } catch {
      /* the user closed the share sheet */
    }
  };
  return (
    <Modal title={`Share: ${title}`} onClose={onClose}>
      <label className="sr-only" htmlFor="share-text">Message</label>
      <textarea id="share-text" rows={8} value={body} onChange={(e) => setBody(e.target.value)} style={{ width: '100%', fontFamily: 'inherit' }} />
      <p className="mut" style={{ fontSize: 12, margin: '6px 0 12px' }}>You can change the message before you share it.</p>
      <div className="share-grid">
        {native && (
          <button type="button" className="share-opt" onClick={sheet}>
            <Icon n="share" /> <span>Share via…</span>
          </button>
        )}
        <button type="button" className="share-opt wa" onClick={() => go(`https://wa.me/?text=${encodeURIComponent(body)}`)}>
          <Icon n="chat" /> <span>WhatsApp</span>
        </button>
        <button type="button" className="share-opt em" onClick={() => go(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`)}>
          <Icon n="mail" /> <span>Email</span>
        </button>
        <button type="button" className="share-opt" onClick={copy}>
          <Icon n="copy" /> <span>Copy text</span>
        </button>
      </div>
    </Modal>
  );
}
