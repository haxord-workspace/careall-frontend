import { useEffect, useState, type ComponentType, type SVGProps } from 'react';

type Flags = Record<string, ComponentType<SVGProps<SVGSVGElement> & { title?: string }>>;

// All flags live in one lazily loaded chunk, fetched the first time a flag is shown.
let cache: Flags | null = null;
let loading: Promise<Flags> | null = null;
const load = () => (loading ??= import('country-flag-icons/react/3x2').then((m) => (cache = m as unknown as Flags)));

/** The flag of a country from its 2-letter code (e.g. SA, AE). Shows a blank tile while loading or if the code is unknown. */
export function Flag({ iso, size = '', title }: { iso: string | null | undefined; size?: '' | 'lg'; title?: string }) {
  const [flags, setFlags] = useState<Flags | null>(cache);
  useEffect(() => {
    if (!flags && iso) load().then(setFlags).catch(() => undefined);
  }, [flags, iso]);
  if (!iso) return null;
  const F = flags?.[iso.trim().toUpperCase()];
  return <span className={`flag ${size}`} title={title} aria-hidden={title ? undefined : true}>{F ? <F title={title} /> : null}</span>;
}

/** A country name with its flag in front. */
export function CountryName({ iso, name }: { iso: string | null | undefined; name: string }) {
  return (
    <span className="cty">
      <Flag iso={iso} />
      {name}
    </span>
  );
}
