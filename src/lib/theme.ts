import { useCallback, useState } from 'react';

/** Light or dark look. Saved per browser; with nothing saved, the device's own setting decides. */
export type Theme = 'light' | 'dark';

const KEY = 'careall-theme';

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function system(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0B1020' : '#0F2A78');
}

/** Run once before the first render, so the page never flashes the wrong theme. */
export function initTheme() {
  apply(saved() ?? system());
  // Follow the device setting until the user picks a theme here.
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (!saved()) apply(system());
    });
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  const toggle = useCallback(() => {
    const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: still switch for this visit */
    }
    apply(next);
    setTheme(next);
  }, []);
  return { theme, toggle };
}
