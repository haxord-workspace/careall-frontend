import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fileUrl, openFile, upload } from '../lib/api';
import { initials, grad } from '../lib/format';
import { Icon } from './icons';
import { useToast } from './ui';

/**
 * A logo from its public address. If that address fails (for example a storage URL browsers cannot read),
 * it loads the same file through the signed-in file route instead, so a saved logo always shows.
 */
export function LogoImg({ src, fileId, alt = '', fallback = null, style }: { src: string | null | undefined; fileId?: string | null; alt?: string; fallback?: ReactNode; style?: React.CSSProperties }) {
  const [url, setUrl] = useState<string | null>(src ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setUrl(src ?? null);
    setFailed(false);
  }, [src]);
  useEffect(() => {
    if (url || !fileId || failed) return;
    let live = true;
    fileUrl(fileId).then((u) => live && setUrl(u), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [url, fileId, failed]);
  if (failed || (!url && !fileId)) return <>{fallback}</>;
  if (!url) return null;
  return (
    <img
      src={url}
      alt={alt}
      style={style}
      onError={() => {
        // The public address did not load: try the signed-in route once, otherwise show the fallback.
        if (fileId && !url.startsWith('blob:')) setUrl(null);
        else setFailed(true);
      }}
    />
  );
}

/** Shows a protected image (photo, logo) fetched with the user's token. Nothing is public. */
export function SecureImg({ id, alt, fallback }: { id: string | null | undefined; alt: string; fallback?: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setSrc(null);
    if (id) fileUrl(id).then((u) => live && setSrc(u)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);
  if (!src) return <>{fallback ?? null}</>;
  return <img src={src} alt={alt} />;
}

export function Avatar({ name, fileId, size = '' }: { name: string; fileId?: string | null; size?: '' | 'sm' | 'lg' | 'xl' }) {
  return (
    <span className={`av ${size} ${grad(name)}`}>
      <SecureImg id={fileId} alt={name} fallback={initials(name)} />
    </span>
  );
}

/** Inline preview of a protected image or PDF (fetched with the user's token). Other files show an icon. */
export function FilePreview({ id, alt }: { id: string; alt: string }) {
  const [f, setF] = useState<{ url: string; type: string } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    setF(null);
    setErr(false);
    fileUrl(id)
      .then(async (url) => {
        const type = (await (await fetch(url)).blob()).type;
        if (live) setF({ url, type });
      })
      .catch(() => live && setErr(true));
    return () => {
      live = false;
    };
  }, [id]);
  if (err)
    return (
      <div className="mut" style={{ display: 'grid', justifyItems: 'center', gap: 6, fontSize: 13, padding: 12, textAlign: 'center' }}>
        <Icon n="alert" />
        This file could not be loaded.
      </div>
    );
  if (!f) return <div className="spin" />;
  if (f.type.startsWith('image/')) return <img src={f.url} alt={alt} />;
  if (f.type === 'application/pdf') return <iframe src={`${f.url}#toolbar=0&view=FitH`} title={alt} style={{ width: '100%', height: '100%', border: 0 }} />;
  return <Icon n="file" size="lg" />;
}

export function SecureVideo({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    fileUrl(id).then(setSrc).catch(() => undefined);
  }, [id]);
  return src ? <video src={src} controls style={{ width: '100%', borderRadius: 14, background: '#000', maxHeight: 360 }} /> : <div className="spin" />;
}

/** Upload box. Calls onUploaded with the new file id. */
export function FileDrop({ kind, accept, label, hint, onUploaded, previewId, image, paste }: { kind: string; accept: string; label: string; hint?: string; onUploaded: (id: string, name: string) => void | Promise<void>; previewId?: string | null; image?: boolean; paste?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const toast = useToast();
  // With `paste`, a file or screenshot pasted anywhere (Ctrl+V) while this box is shown is uploaded here,
  // unless the paste goes into a text field.
  useEffect(() => {
    if (!paste) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) && !e.clipboardData?.files.length) return;
      const f = e.clipboardData?.files[0];
      if (!f) return;
      e.preventDefault();
      pick(f.name && f.name !== 'image.png' ? f : new File([f], `pasted-${Date.now()}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type }));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });
  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try {
      const r = await upload(f, kind);
      setName(f.name);
      await onUploaded(r.id, f.name);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  }
  return (
    <label
      className="dz"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        pick(e.dataTransfer.files[0]);
      }}
    >
      <div className="ph0">{image && previewId ? <SecureImg id={previewId} alt={label} fallback={<Icon n="image" />} /> : <Icon n={busy ? 'refresh' : previewId ? 'check' : 'upload'} />}</div>
      <div style={{ minWidth: 0 }}>
        <b>{label}</b>
        <div className="mut" style={{ fontSize: 12.5 }}>{busy ? 'Uploading and encrypting…' : name ?? (previewId ? `Uploaded. Click${paste ? ', paste' : ''} to replace.` : hint ?? (paste ? 'Click, drop, or paste (Ctrl+V) a file' : 'Click or drop a file'))}</div>
      </div>
      <input ref={ref} type="file" accept={accept} style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} />
    </label>
  );
}

export function FileButton({ id, children = 'Open' }: { id: string | null | undefined; children?: ReactNode }) {
  const toast = useToast();
  if (!id) return <span className="mut">–</span>;
  return (
    <button className="btn sm s" onClick={() => openFile(id).catch((e) => toast((e as Error).message, 'err'))}>
      <Icon n="eye" size="sm" />
      {children}
    </button>
  );
}
