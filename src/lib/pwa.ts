import { useSyncExternalStore } from 'react';

/**
 * Installable app (PWA): registers the service worker in production, keeps the browser's install prompt
 * for an "Install app" button, and tells the page when a new version is ready.
 */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: InstallPrompt | null = null;
let waiting: ServiceWorker | null = null;
let snapshot = { canInstall: false, updateReady: false };
const subs = new Set<() => void>();
const emit = () => {
  snapshot = { canInstall: Boolean(deferred), updateReady: Boolean(waiting) };
  subs.forEach((f) => f());
};

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
/** iPhone and iPad have no install prompt: the app is added from Safari's Share menu. */
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function usePwa() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => snapshot,
  );
}

/** Shows the browser's install dialog. Returns true when the user installed the app. */
export async function installApp() {
  if (!deferred) return false;
  const p = deferred;
  deferred = null;
  emit();
  await p.prompt();
  return (await p.userChoice).outcome === 'accepted';
}

/** Switches to the new version (the page reloads when it takes over). */
export function applyUpdate() {
  waiting?.postMessage('skipWaiting');
}

function track(reg: ServiceWorkerRegistration) {
  const ready = (w: ServiceWorker | null) => {
    if (w && navigator.serviceWorker.controller) {
      waiting = w;
      emit();
    }
  };
  ready(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => w.state === 'installed' && ready(w));
  });
}

export function registerPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        track(reg);
        // Look for a new deploy every hour and whenever the app comes back to the front.
        setInterval(() => reg.update().catch(() => undefined), 60 * 60 * 1000);
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => undefined));
      })
      .catch(() => undefined);
  });
}
