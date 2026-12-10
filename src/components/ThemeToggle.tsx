import { useState } from 'react';
import { useTheme } from '../lib/theme';
import { Icon } from './icons';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const [interacted, setInteracted] = useState(false);

  const isDark = theme === 'dark';

  function handleToggle() {
    setInteracted(true);
    toggleTheme();
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      title="Toggle dark mode"
      onClick={handleToggle}
      className="relative inline-flex h-8 w-14 flex-none cursor-pointer items-center rounded-full border border-border bg-surface-2 p-0.5 before:absolute before:-inset-1.5 before:content-[''] hover:border-primary/50 focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card shadow-sm dark:shadow-none ${
          interacted ? 'transition-transform duration-200 ease-out motion-reduce:transition-none' : ''
        } ${isDark ? 'translate-x-6' : 'translate-x-0'}`}
      >
        <span
          key={theme}
          className={`inline-flex items-center justify-center ${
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
