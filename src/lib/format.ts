/** Display helpers. Amounts arrive from the API as decimal strings and are only formatted here. */
export function money(v: string | number | null | undefined, cur = 'USD'): string {
  if (v === null || v === undefined || v === '') return '–';
  const n = Number(v);
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}${cur ? `${cur} ` : ''}${s}`;
}
export const amt = (v: string | number | null | undefined) => money(v, '');

export function date(v: string | null | undefined): string {
  if (!v) return '–';
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v);
  // dd/mm/yyyy everywhere, whatever the computer's language settings.
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function dateTime(v: string | null | undefined): string {
  if (!v) return '–';
  return new Date(v).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function ago(v: string): string {
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return date(v);
}
export const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
export const monthStart = () => `${today().slice(0, 7)}-01`;
export const yearStart = () => `${today().slice(0, 4)}-01-01`;
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '–');

const GRADS = ['bg-p', 'bg-g', 'bg-v', 'bg-c', 'bg-r', 'bg-a'];
export const grad = (seed: string) => GRADS[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length];

/** Pill colour for statuses across the app. */
export function tone(s: string | null | undefined): string {
  switch (s) {
    case 'Published': case 'paid': case 'active': case 'posted': case 'done': case 'arrived': case 'departed': case 'Departed': case 'valid': case 'accepted': case 'completed': case 'issued': case 'verified':
      return 'ok';
    case 'pending': case 'new': case 'open': case 'submitted':
      return 'wa';
    case 'Draft': case 'draft':
      return 'mu';
    case 'In process': case 'processing': case 'selected': case 'sent': case 'part_paid': case 'visa_received': case 'checked': case 'payment_verified':
      return 'in';
    case 'Rejected': case 'overdue': case 'void': case 'cancelled': case 'released': case 'suspended': case 'expired': case 'declined': case 'rejected':
      return 'bd';
    default:
      return 'mu';
  }
}
