/**
 * API client. The access token lives in memory only; the refresh token is an httpOnly cookie the browser
 * sends to /auth/refresh. Every request carries the CSRF header the API requires.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly errors?: Array<{ path: string; message: string }>,
  ) {
    super(message);
  }
}

let token: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onLost: () => void = () => undefined;

export const setToken = (t: string | null) => {
  token = t;
};
export const hasToken = () => Boolean(token);
export const onAuthLost = (fn: () => void) => {
  onLost = fn;
};

function headers(json: boolean): Record<string, string> {
  return { 'X-Requested-With': 'careall', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

async function problem(r: Response): Promise<ApiError> {
  try {
    const b = await r.json();
    return new ApiError(r.status, b.code ?? 'error', b.detail ?? b.message ?? r.statusText, b.errors);
  } catch {
    return new ApiError(r.status, 'error', r.status >= 500 ? 'The server had a problem. Please try again.' : r.statusText);
  }
}

/** Exchanges the refresh cookie for a new access token. Shared by concurrent callers. */
export function refresh(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: headers(false) })
    .then(async (r) => {
      if (!r.ok) return false;
      const b = await r.json();
      token = b.accessToken;
      lastProfile = b.user;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}
export let lastProfile: unknown = null;

type Query = Record<string, string | number | boolean | null | undefined>;
function qs(q?: Query) {
  if (!q) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

async function send(path: string, init: RequestInit, retry = true): Promise<Response> {
  const r = await fetch(`${BASE}${path}`, { ...init, credentials: 'include' });
  if (r.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refresh()) {
      const h = new Headers(init.headers);
      h.set('Authorization', `Bearer ${token}`);
      return send(path, { ...init, headers: h }, false);
    }
    onLost();
  }
  return r;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; query?: Query } = {}): Promise<T> {
  const json = opts.body !== undefined;
  const r = await send(`${path}${qs(opts.query)}`, { method: opts.method ?? (json ? 'POST' : 'GET'), headers: headers(json), body: json ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw await problem(r);
  if (r.status === 204) return undefined as T;
  const ct = r.headers.get('content-type') ?? '';
  return (ct.includes('json') ? r.json() : r.text()) as Promise<T>;
}

export const get = <T = any>(path: string, query?: Query) => api<T>(path, { query });
export const post = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
export const patch = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body });
export const put = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body });
export const del = <T = any>(path: string) => api<T>(path, { method: 'DELETE' });

/** Uploads one file. Personal files are encrypted by the API before storage. */
export async function upload(file: File, kind: string): Promise<{ id: string; name: string; size: number }> {
  const fd = new FormData();
  fd.append('kind', kind);
  fd.append('file', file);
  const r = await send('/files', { method: 'POST', headers: headers(false), body: fd });
  if (!r.ok) throw await problem(r);
  return r.json();
}

const blobCache = new Map<string, string>();
/** Fetches a protected file with the token and returns an object URL (cached for the session). */
export async function fileUrl(id: string): Promise<string> {
  const hit = blobCache.get(id);
  if (hit) return hit;
  const r = await send(`/files/${id}`, { headers: headers(false) });
  if (!r.ok) throw await problem(r);
  const url = URL.createObjectURL(await r.blob());
  blobCache.set(id, url);
  return url;
}
export function clearFileCache() {
  for (const u of blobCache.values()) URL.revokeObjectURL(u);
  blobCache.clear();
}

/** Downloads an export (CSV, Excel) or a protected file to the user's device. */
export async function download(path: string, filename: string, query?: Query) {
  const r = await send(`${path}${qs(query)}`, { headers: headers(false) });
  if (!r.ok) throw await problem(r);
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function openFile(id: string) {
  const url = await fileUrl(id);
  window.open(url, '_blank', 'noopener');
}
