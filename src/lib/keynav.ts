/**
 * Arrow-key navigation for the whole app.
 *
 * Up / Down / Left / Right move the focus to the nearest button, link, field or clickable row in that
 * direction (spatial navigation). Enter or Space opens a focused clickable row. Open dialogs keep the focus
 * inside them; the sidebar and the page are linked with Left and Right.
 *
 * Keys are left alone when something else needs them: text being edited (Left/Right move the caret), number
 * and date fields, radio buttons, an open dropdown, or a key with Ctrl/Alt/Meta held.
 */

/** Clickable things without their own keyboard handling get a tabindex of -1 when focused by arrow. */
const ROWS = 'tr.cl, .vrow, .dd .it';
const FOCUSABLE = `a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]):not([type="file"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), ${ROWS}`;

type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Inputs whose arrow keys change the value: never take arrows from them. */
const VALUE_INPUTS = new Set(['number', 'date', 'datetime-local', 'month', 'time', 'week', 'range', 'radio', 'color']);
/** Inputs where Up/Down are free (Left/Right still move the caret). */
const TEXT_INPUTS = new Set(['text', 'search', 'email', 'tel', 'url', 'password', '']);

function visible(el: Element) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none';
}

function candidates(scope: Element, from: Element | null) {
  const out: HTMLElement[] = [];
  scope.querySelectorAll<HTMLElement>(FOCUSABLE).forEach((el) => {
    if (el === from || el.closest('[aria-hidden="true"], [inert]')) return;
    if (visible(el)) out.push(el);
  });
  return out;
}

/** Picks the nearest element in a direction. Elements in the same column (or row) win over closer diagonal ones. */
function nearest(from: DOMRect, list: HTMLElement[], dir: Dir) {
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  const fx = from.left + from.width / 2;
  const fy = from.top + from.height / 2;
  for (const el of list) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let primary: number;
    let gap: number;
    if (dir === 'down' || dir === 'up') {
      if (dir === 'down' ? cy <= fy + 2 : cy >= fy - 2) continue;
      primary = dir === 'down' ? r.top - from.bottom : from.top - r.bottom;
      gap = Math.max(0, r.left - from.right, from.left - r.right);
    } else {
      if (dir === 'right' ? cx <= fx + 2 : cx >= fx - 2) continue;
      primary = dir === 'right' ? r.left - from.right : from.left - r.right;
      gap = Math.max(0, r.top - from.bottom, from.top - r.bottom);
      if (gap > 0) continue; // Left/Right stay on the same line (other areas are reached from the edge)
    }
    const score = Math.max(primary, 0) + gap * 4 + (gap > 0 ? 400 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

function focus(el: HTMLElement) {
  if (el.matches(ROWS) && !el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
  const t = (document.activeElement ?? document.body) as HTMLElement;

  // Enter / Space open a focused clickable row (buttons and links handle these themselves).
  if ((e.key === 'Enter' || e.key === ' ') && t.matches(ROWS)) {
    e.preventDefault();
    t.click();
    return;
  }

  const dir = DIRS[e.key];
  if (!dir) return;
  if (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
  if (t.tagName === 'INPUT') {
    const type = (t as HTMLInputElement).type;
    if (VALUE_INPUTS.has(type)) return;
    if (TEXT_INPUTS.has(type) && (dir === 'left' || dir === 'right')) return;
    if (t.getAttribute('aria-expanded') === 'true') return; // open dropdown: its own list
  }
  if (t.getAttribute('role') === 'radio') return;

  // Areas: an open dialog (focus stays inside), or the sidebar, the top bar and the page, linked at their edges.
  const modal = [...document.querySelectorAll('[role="dialog"]')].filter(visible).pop();
  const area = (sel: string) => {
    const el = document.querySelector(sel);
    return el && visible(el) ? el : null;
  };
  const side = area('.side');
  const top = area('.top');
  const page = area('.page') ?? document.body;
  const firstIn = (el: Element | null) =>
    el ? (candidates(el, null).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left)[0] ?? null) : null;
  const here = t.getBoundingClientRect();
  /** Page items that are not hidden under the sticky top bar. */
  const pageItems = () => {
    const floor = top ? top.getBoundingClientRect().bottom : 0;
    return candidates(page, t).filter((el) => el.getBoundingClientRect().bottom > floor + 4);
  };
  const sideLink = () => side?.querySelector<HTMLElement>('a.on, .nv.on') ?? firstIn(side);

  let next: HTMLElement | null = null;
  if (modal) {
    next = modal.contains(t) ? nearest(here, candidates(modal, t), dir) : firstIn(modal);
  } else if (side && side.contains(t)) {
    next = nearest(here, candidates(side, t), dir);
    if (!next && dir === 'right') next = nearest(here, pageItems(), 'right') ?? firstIn(page);
  } else if (top && top.contains(t)) {
    next = dir === 'left' || dir === 'right' ? nearest(here, candidates(top, t), dir) : null;
    if (!next && dir === 'down') next = nearest(here, pageItems(), 'down') ?? firstIn(page);
    if (!next && dir === 'left') next = sideLink();
  } else if (page.contains(t) && t !== document.body) {
    next = nearest(here, pageItems(), dir);
    if (!next && dir === 'up' && top) next = nearest(here, candidates(top, null), 'up') ?? firstIn(top);
    if (!next && dir === 'left') next = sideLink();
  } else {
    next = firstIn(page);
  }
  if (!next) return;
  e.preventDefault();
  focus(next);
}

let installed = false;
/** Turns on arrow-key navigation once for the whole app. */
export function installKeyNav() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('keydown', onKey);
}
