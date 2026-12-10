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
      className="login-rise hidden max-w-xl flex-col gap-5 md:flex"
    >
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-text">
          <Icon n="plane" size="sm" className="text-primary" />
          <span>Ethiopia → Gulf recruitment</span>
        </span>
      </div>

      <h1 className="max-w-xl text-balance text-[clamp(1.75rem,3.2vw+0.5rem,3rem)] font-bold leading-[1.1] tracking-tight text-text">
        {portal === 'staff'
          ? 'Every candidate, every step, every birr.'
          : 'Choose, track and receive your candidates.'}
      </h1>

      <ul className="flex max-w-lg flex-col gap-3 [@media(max-height:640px)]:lg:hidden">
        {benefits.map((b) => (
          <li
            key={b.text}
            className="flex items-center gap-2.5 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm text-text transition-colors duration-150 hover:border-primary/40 sm:text-base [@media(max-height:760px)]:py-2"
          >
            <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon n={b.icon} size="sm" />
            </span>
            <span className="font-medium leading-snug">{b.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
