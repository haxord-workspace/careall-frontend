import type { KeyboardEvent } from 'react';

export type PortalRole = 'staff' | 'client';

interface RoleSwitchProps {
  value: PortalRole;
  onChange: (next: PortalRole) => void;
}

const OPTIONS: Array<{ value: PortalRole; label: string }> = [
  { value: 'staff', label: 'Staff' },
  { value: 'client', label: 'Client' },
];

/**
 * Accessible segmented control with arrow-key navigation and transform-based active pill.
 */
export function RoleSwitch({ value, onChange }: RoleSwitchProps) {
  const activeIdx = value === 'client' ? 1 : 0;

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(OPTIONS[(idx + 1) % OPTIONS.length].value);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(OPTIONS[(idx - 1 + OPTIONS.length) % OPTIONS.length].value);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(OPTIONS[0].value);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(OPTIONS[OPTIONS.length - 1].value);
    }
  }

  return (
    <div
      role="tablist"
      aria-label="Workspace role"
      className="relative grid h-10 w-full grid-cols-2 rounded-xl border border-border bg-login-bg p-1 dark:bg-surface-2"
    >
      {/* Sliding active indicator */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-0.25rem)] rounded-[10px] bg-primary shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none dark:bg-primary-hover"
        style={{ transform: `translateX(${activeIdx * 100}%)` }}
      />

      {OPTIONS.map((opt, idx) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            id={`role-tab-${opt.value}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={`relative z-10 flex h-full cursor-pointer items-center justify-center rounded-[10px] px-3 text-sm font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
              selected ? 'text-primary-foreground' : 'text-muted hover:text-text'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
