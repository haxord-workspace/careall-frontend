import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from '../ThemeToggle';

interface AuthLayoutProps {
  brandPanel: ReactNode;
  formCard: ReactNode;
}

/**
 * Three-row aligned login shell (header / main / footer) sharing one max-w-7xl container.
 * Flat light (#F7F9FC) and dark (#080D18) backgrounds with zero decorative overlays.
 */
export function AuthLayout({ brandPanel, formCard }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-login-bg text-text transition-colors duration-200">
      {/* Row 1: Header */}
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6 sm:py-6 lg:px-10">
        <div className="flex items-center gap-3.5">
          <BrandLogo />
          <span className="hidden h-8 w-px bg-border md:inline-block" aria-hidden="true" />
          <span className="hidden text-xs font-semibold uppercase tracking-[0.14em] text-muted md:inline-block">
            Foreign Employment Agency
          </span>
        </div>

        <ThemeToggle />
      </header>

      {/* Row 2: Main */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-6 sm:px-6 md:py-8 lg:px-10 lg:py-12">
        <div className="w-full">
          {/* Mobile-only compact agency subtitle + location pill */}
          <div className="mb-6 flex flex-col items-center gap-2.5 text-center md:hidden">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Foreign Employment Agency
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-text">
              <Icon n="plane" size="sm" className="text-primary" />
              <span>Ethiopia → Gulf recruitment</span>
            </span>
          </div>

          <div className="grid w-full items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-12 xl:gap-20">
            {brandPanel}
            {formCard}
          </div>
        </div>
      </main>

      {/* Row 3: Footer */}
      <footer className="mx-auto w-full max-w-7xl px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-xs font-medium text-muted sm:px-6 sm:py-6 md:text-left lg:px-10">
        Addis Ababa · Ethiopia
      </footer>
    </div>
  );
}
