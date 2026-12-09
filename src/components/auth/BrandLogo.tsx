import { useState } from 'react';

interface BrandLogoProps {
  className?: string;
  lightSrc?: string;
  darkSrc?: string;
}

/**
 * Reusable Careall official logo slot with explicit dimensions to prevent layout shift.
 * Accepts optional lightSrc/darkSrc so a dedicated light-background variant can be dropped in without code changes.
 */
export function BrandLogo({
  className = '',
  lightSrc = '/careall-logo.png',
  darkSrc = '/careall-logo.png',
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`inline-flex items-center gap-2.5 font-extrabold tracking-tight text-text ${className}`}
      >
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-extrabold text-primary-foreground">
          C
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-lg">Careall</span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Foreign Employment Agency
          </span>
        </span>
      </span>
    );
  }

  return (
    <>
      <img
        src={lightSrc}
        alt="Careall Foreign Employment Agency"
        width={1024}
        height={792}
        decoding="async"
        onError={() => setFailed(true)}
        style={{ filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.18))' }}
        className={`h-10 w-auto select-none object-contain sm:h-14 lg:h-16 dark:hidden ${className}`}
      />
      <img
        src={darkSrc}
        alt="Careall Foreign Employment Agency"
        width={1024}
        height={792}
        decoding="async"
        onError={() => setFailed(true)}
        className={`hidden h-10 w-auto select-none object-contain sm:h-14 lg:h-16 dark:block ${className}`}
      />
    </>
  );
}

