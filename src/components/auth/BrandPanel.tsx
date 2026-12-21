import { Icon } from '../icons';

interface BrandPanelProps {
  portal: 'staff' | 'client';
}

export function BrandPanel({ portal }: BrandPanelProps) {
  const benefits = [
    {
      icon: 'shield',
      text: 'Personal data and documents are encrypted',
    },
    {
      icon: 'plane',
      text: 'LMIS and processing tracked step by step',
    },
    {
      icon: 'book',
      text:
        portal === 'staff'
          ? 'Full double-entry accounting'
          : 'Invoices and payments in one place',
    },
  ] as const;

  return (
    <section
      aria-label="Careall overview"
      className="login-rise hidden max-w-xl flex-col gap-6 md:flex lg:gap-8"
    >
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-text">
          <Icon n="plane" size="sm" className="text-primary" />
          <span>Ethiopia → Gulf recruitment</span>
        </span>
      </div>

      <h1 className="max-w-xl text-balance text-3xl font-bold leading-[1.1] tracking-tight text-text sm:text-4xl xl:text-5xl">
        {portal === 'staff'
          ? 'Every candidate, every step, every birr.'
          : 'Choose, track and receive your candidates.'}
      </h1>

      <ul className="flex max-w-lg flex-col gap-3">
        {benefits.map((b) => (
          <li
            key={b.text}
            className="flex items-center gap-3.5 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-text transition-colors duration-150 hover:border-primary/40 sm:text-base"
          >
            <span className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-10 sm:w-10">
              <Icon n={b.icon} size="sm" />
            </span>
            <span className="font-medium leading-snug">{b.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
