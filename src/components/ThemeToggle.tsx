import { useEffect, useState } from 'react';
import { Icon } from './icons';

type Theme = 'light' | 'dark';
const STORAGE_KEY = 'careall-theme';

function readInitialTheme(): Theme {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
  }
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  }
  return 'light';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const isDark = theme === 'dark';

  function handleToggle() {
    setInteracted(true);
    setTheme(isDark ? 'light' : 'dark');
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      title="Toggle dark mode"
      onClick={handleToggle}
      className="relative inline-flex h-8 w-14 flex-none cursor-pointer items-center rounded-full border border-border bg-surface-2 p-0.5 transition-colors duration-150 before:absolute before:-inset-1.5 before:content-[''] hover:border-primary/50 focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-login-bg motion-reduce:transition-none"
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card shadow-sm dark:shadow-none ${
          interacted ? 'transition-transform duration-200 ease-out motion-reduce:transition-none' : ''
        } ${isDark ? 'translate-x-6' : 'translate-x-0'}`}
      >
        <span
          key={theme}
          className={`inline-flex items-center justify-center transition-[opacity,transform] duration-150 motion-reduce:transition-none ${
            interacted ? 'theme-icon-swap' : ''
          }`}
        >
          <Icon
            n={isDark ? 'moon' : 'sun'}
            className={`h-3.5 w-3.5 ${isDark ? 'text-primary' : 'text-amber-500'}`}
          />
        </span>
      </span>
    </button>
  );
}
