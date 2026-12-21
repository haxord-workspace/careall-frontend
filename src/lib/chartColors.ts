import { useEffect, useState } from 'react';

export interface ChartColors {
  chart: [string, string, string, string, string, string];
  border: string;
  muted: string;
  card: string;
  text: string;
  surface2: string;
}

const FALLBACK: ChartColors = {
  chart: ['#2563EB', '#0EA5E9', '#14B8A6', '#F59E0B', '#64748B', '#EF4444'],
  border: '#E2E8F0',
  muted: '#64748B',
  card: '#FFFFFF',
  text: '#111827',
  surface2: '#F1F5F9',
};

function readChartColors(): ChartColors {
  if (typeof window === 'undefined') return FALLBACK;
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => s.getPropertyValue(name).trim() || fb;
  return {
    chart: [
      v('--chart-1', FALLBACK.chart[0]),
      v('--chart-2', FALLBACK.chart[1]),
      v('--chart-3', FALLBACK.chart[2]),
      v('--chart-4', FALLBACK.chart[3]),
      v('--chart-5', FALLBACK.chart[4]),
      v('--chart-6', FALLBACK.chart[5]),
    ],
    border: v('--border', FALLBACK.border),
    muted: v('--muted', FALLBACK.muted),
    card: v('--card', FALLBACK.card),
    text: v('--text', FALLBACK.text),
    surface2: v('--surface-2', FALLBACK.surface2),
  };
}

/** Reads chart and surface tokens from CSS variables and updates automatically when data-theme changes. */
export function useChartColors(): ChartColors {
  const [colors, setColors] = useState<ChartColors>(readChartColors);

  useEffect(() => {
    const sync = () => setColors(readChartColors());
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  return colors;
}
